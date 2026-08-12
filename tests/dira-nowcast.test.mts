import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { nowcastTarget, preferredObservation, proxyFreshness, type ProxyReading } from '@/services/dira/nowcast';
import type { DiraTarget, NowcastProxy, Observation } from '@/services/dira/types';

const ANCHOR_DATE = '2026-01-31';
const NOW = '2026-02-28';

function proxy(overrides: Partial<NowcastProxy> = {}): NowcastProxy {
  return { id: 'proxy-a', label: 'Proxy A', weight: 0.5, elasticity: 1, publicationLagDays: 30, ...overrides };
}

function makeTarget(proxies: NowcastProxy[]): DiraTarget {
  return {
    id: 'gdp-total',
    goalId: 'goal-economy',
    label: 'GDP',
    labelSw: 'Pato la taifa',
    unit: 'USD',
    direction: 'increase',
    growth: 'compound',
    baseline: { value: 100, asOf: '2025-12-31', provenance: 'official' },
    targetValue: 1000,
    targetDate: '2050-12-31',
    driverNodes: ['gdp.total'],
    nowcastProxies: proxies,
    citation: 'test',
  };
}

const anchor: Observation = { value: 100, asOf: ANCHOR_DATE, provenance: 'official' };

function reading(proxyId: string, change: number, asOf = NOW): ProxyReading {
  return { proxyId, changeSinceAnchor: change, asOf };
}

describe('proxyFreshness', () => {
  it('leaves a reading at full weight inside its publication lag', () => {
    assert.equal(proxyFreshness(proxy({ publicationLagDays: 30 }), '2026-02-20', NOW), 1);
  });

  it('discounts a reading that is overdue', () => {
    const freshness = proxyFreshness(proxy({ publicationLagDays: 30 }), '2025-12-01', NOW);
    assert.ok(freshness < 1 && freshness > 0.2);
  });

  it('floors a badly stale reading rather than dropping it to zero', () => {
    assert.equal(proxyFreshness(proxy({ publicationLagDays: 30 }), '2020-01-01', NOW), 0.2);
  });
});

describe('nowcastTarget', () => {
  it('reports unavailable and falls back to the anchor when no proxy reported', () => {
    const result = nowcastTarget(makeTarget([proxy()]), anchor, [], NOW);
    assert.equal(result.available, false);
    assert.equal(result.nowcast.value, anchor.value);
    assert.equal(result.coverage, 0);
  });

  it('moves the anchor by the elasticity-weighted proxy blend', () => {
    // Two equal proxies, both elasticity 1, both up 10% -> the target is up 10%.
    const target = makeTarget([proxy({ id: 'a' }), proxy({ id: 'b' })]);
    const result = nowcastTarget(target, anchor, [reading('a', 0.1), reading('b', 0.1)], NOW);
    assert.ok(Math.abs(result.nowcast.value - 110) < 1e-6);
    assert.equal(result.nowcast.provenance, 'nowcast');
  });

  it('scales a proxy move by its elasticity', () => {
    // One proxy up 10% with elasticity 0.5 implies a 5% move in the target.
    const target = makeTarget([proxy({ id: 'a', elasticity: 0.5, weight: 1 })]);
    const result = nowcastTarget(target, anchor, [reading('a', 0.1)], NOW);
    assert.ok(Math.abs(result.nowcast.value - 105) < 1e-6);
  });

  it('reports partial coverage when only some proxies reported', () => {
    const target = makeTarget([proxy({ id: 'a', weight: 0.75 }), proxy({ id: 'b', weight: 0.25 })]);
    const result = nowcastTarget(target, anchor, [reading('a', 0.1)], NOW);
    assert.ok(Math.abs(result.coverage - 0.75) < 1e-9);
    // The single reporting proxy carries the whole estimate.
    assert.ok(Math.abs(result.nowcast.value - 110) < 1e-6);
  });

  it('is less confident when proxies disagree', () => {
    const target = makeTarget([proxy({ id: 'a' }), proxy({ id: 'b' })]);
    const agree = nowcastTarget(target, anchor, [reading('a', 0.1), reading('b', 0.1)], NOW);
    const disagree = nowcastTarget(target, anchor, [reading('a', 0.3), reading('b', -0.2)], NOW);
    assert.ok(
      (disagree.nowcast.confidence ?? 1) < (agree.nowcast.confidence ?? 0),
      'contradictory proxies should lower confidence',
    );
  });

  it('is less confident when coverage is thin', () => {
    const target = makeTarget([proxy({ id: 'a', weight: 0.5 }), proxy({ id: 'b', weight: 0.5 })]);
    const full = nowcastTarget(target, anchor, [reading('a', 0.1), reading('b', 0.1)], NOW);
    const partial = nowcastTarget(target, anchor, [reading('a', 0.1)], NOW);
    assert.ok((partial.nowcast.confidence ?? 1) < (full.nowcast.confidence ?? 0));
  });

  it('is less confident as the official anchor ages', () => {
    const target = makeTarget([proxy({ id: 'a', weight: 1 })]);
    const fresh = nowcastTarget(target, { ...anchor, asOf: '2026-02-01' }, [reading('a', 0.1)], NOW);
    const stale = nowcastTarget(target, { ...anchor, asOf: '2024-02-01' }, [reading('a', 0.1)], NOW);
    assert.ok((stale.nowcast.confidence ?? 1) < (fresh.nowcast.confidence ?? 0));
  });

  it('keeps confidence inside its bounds', () => {
    const target = makeTarget([proxy({ id: 'a', weight: 1 })]);
    const result = nowcastTarget(target, anchor, [reading('a', 0.1)], NOW);
    const confidence = result.nowcast.confidence ?? -1;
    assert.ok(confidence > 0 && confidence <= 0.99);
  });

  it('attributes the movement to named proxies, strongest first', () => {
    const target = makeTarget([proxy({ id: 'a', weight: 0.5 }), proxy({ id: 'b', weight: 0.5 })]);
    const result = nowcastTarget(target, anchor, [reading('a', 0.3), reading('b', 0.02)], NOW);
    assert.equal(result.contributions[0]?.proxyId, 'a');
    assert.equal(result.contributions.length, 2);
  });

  it('discounts a stale proxy relative to a fresh one', () => {
    const target = makeTarget([proxy({ id: 'fresh', weight: 0.5 }), proxy({ id: 'stale', weight: 0.5 })]);
    const result = nowcastTarget(
      target,
      anchor,
      [reading('fresh', 0.2, NOW), reading('stale', 0, '2024-01-01')],
      NOW,
    );
    const fresh = result.contributions.find(c => c.proxyId === 'fresh');
    const stale = result.contributions.find(c => c.proxyId === 'stale');
    assert.ok((fresh?.effectiveWeight ?? 0) > (stale?.effectiveWeight ?? 1));
    // Because the stale proxy is discounted, the estimate leans toward the
    // fresh one rather than sitting at the midpoint.
    assert.ok(result.nowcast.value > 110);
  });
});

describe('preferredObservation', () => {
  it('keeps the official number when the nowcast is not confident enough', () => {
    const target = makeTarget([proxy({ id: 'a', weight: 1 })]);
    const result = nowcastTarget(target, anchor, [reading('a', 0.1)], NOW);
    assert.equal(preferredObservation(result, 0.999).provenance, 'official');
  });

  it('uses a confident, more recent nowcast', () => {
    const target = makeTarget([proxy({ id: 'a', weight: 1 })]);
    const result = nowcastTarget(target, anchor, [reading('a', 0.1)], NOW);
    assert.equal(preferredObservation(result, 0.1).provenance, 'nowcast');
  });

  it('never displaces the official number with an older nowcast', () => {
    const target = makeTarget([proxy({ id: 'a', weight: 1 })]);
    const result = nowcastTarget(target, { ...anchor, asOf: '2026-06-01' }, [reading('a', 0.1)], NOW);
    assert.equal(preferredObservation(result, 0.1).provenance, 'official');
  });

  it('falls back to the anchor when no nowcast is available', () => {
    const result = nowcastTarget(makeTarget([proxy()]), anchor, [], NOW);
    assert.equal(preferredObservation(result).value, anchor.value);
  });
});
