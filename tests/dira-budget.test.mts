import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_BUDGET_CHANNELS, channelShock, optimiseBudget, type BudgetChannel } from '@/services/dira/budget';
import { TWIN_NODES } from '@/config/dira/twin';
import type { DiraTarget } from '@/services/dira/types';

const NOW = '2030-01-01';
const TRILLION = 1_000_000_000_000;

const targets: DiraTarget[] = [
  {
    id: 'gdp-total',
    goalId: 'goal-economy',
    label: 'National economy size',
    labelSw: 'Uchumi',
    unit: 'USD',
    direction: 'increase',
    growth: 'compound',
    baseline: { value: 85e9, asOf: '2025-12-31', provenance: 'seed-estimate' },
    targetValue: 1e12,
    targetDate: '2050-12-31',
    driverNodes: ['gdp.total'],
    nowcastProxies: [],
    latest: { value: 95e9, asOf: NOW, provenance: 'seed-estimate' },
    citation: 'test',
  },
];

describe('channelShock', () => {
  const channel: BudgetChannel = {
    id: 'c',
    label: 'Channel',
    nodeId: 'energy.generation',
    yieldAtReference: 0.1,
    referenceSpend: TRILLION,
  };

  it('delivers the stated yield at the reference spend', () => {
    assert.ok(Math.abs(channelShock(channel, TRILLION) - 0.1) < 1e-9);
  });

  it('buys nothing for nothing', () => {
    assert.equal(channelShock(channel, 0), 0);
    assert.equal(channelShock(channel, -5), 0);
  });

  it('has diminishing returns — doubling spend buys less than double', () => {
    const single = channelShock(channel, TRILLION);
    const double = channelShock(channel, 2 * TRILLION);
    assert.ok(double > single, 'more money should still buy more');
    assert.ok(double < 2 * single, 'but not proportionally more');
  });

  it('stops buying beyond absorptive capacity', () => {
    const capped: BudgetChannel = { ...channel, maxSpend: TRILLION };
    assert.equal(channelShock(capped, 5 * TRILLION), channelShock(capped, TRILLION));
  });

  it('respects a custom concavity', () => {
    const linear: BudgetChannel = { ...channel, alpha: 1 };
    assert.ok(Math.abs(channelShock(linear, 2 * TRILLION) - 0.2) < 1e-9);
  });
});

describe('default budget channels', () => {
  it('spend only into nodes the twin knows about', () => {
    const ids = new Set(TWIN_NODES.map(node => node.id));
    for (const channel of DEFAULT_BUDGET_CHANNELS) {
      assert.ok(ids.has(channel.nodeId), `${channel.id} points at unknown node ${channel.nodeId}`);
    }
  });

  it('use unique ids and positive reference spends', () => {
    assert.equal(new Set(DEFAULT_BUDGET_CHANNELS.map(c => c.id)).size, DEFAULT_BUDGET_CHANNELS.length);
    for (const channel of DEFAULT_BUDGET_CHANNELS) {
      assert.ok(channel.referenceSpend > 0);
      assert.ok(channel.yieldAtReference > 0);
    }
  });
});

describe('optimiseBudget', () => {
  it('allocates nothing when there is nothing to allocate', () => {
    const result = optimiseBudget(0, DEFAULT_BUDGET_CHANNELS, targets, { chunks: 4, asOf: NOW });
    assert.deepEqual(result.recommended.allocations, []);
  });

  it('never allocates more than the budget', () => {
    const budget = 10 * TRILLION;
    const result = optimiseBudget(budget, DEFAULT_BUDGET_CHANNELS, targets, { chunks: 10, asOf: NOW });
    const spent = result.recommended.allocations.reduce((sum, allocation) => sum + allocation.amount, 0);
    assert.ok(spent <= budget + 1e-6);
  });

  it('concentrates on the channel that actually moves the target', () => {
    // Only one of these channels reaches GDP at all; a sane optimiser puts the
    // money there rather than spreading it evenly.
    const channels: BudgetChannel[] = [
      {
        id: 'productive',
        label: 'Productive',
        nodeId: 'manufacturing.output',
        yieldAtReference: 0.2,
        referenceSpend: TRILLION,
      },
      {
        id: 'inert',
        label: 'Inert',
        nodeId: 'life.expectancy',
        yieldAtReference: 0.2,
        referenceSpend: TRILLION,
      },
    ];

    const result = optimiseBudget(4 * TRILLION, channels, targets, { chunks: 8, asOf: NOW });
    const top = result.recommended.allocations[0];
    assert.equal(top?.channelId, 'productive');
    assert.ok(result.improvement > 0, 'the recommendation should beat an even split');
  });

  it('spreads across channels once the best one saturates', () => {
    const channels: BudgetChannel[] = [
      {
        id: 'small-but-good',
        label: 'Small but good',
        nodeId: 'manufacturing.output',
        yieldAtReference: 0.2,
        referenceSpend: TRILLION,
        maxSpend: TRILLION,
      },
      {
        id: 'large',
        label: 'Large',
        nodeId: 'agriculture.productivity',
        yieldAtReference: 0.1,
        referenceSpend: TRILLION,
        maxSpend: 10 * TRILLION,
      },
    ];

    const result = optimiseBudget(6 * TRILLION, channels, targets, { chunks: 12, asOf: NOW });
    assert.equal(result.recommended.allocations.length, 2, 'a saturated channel should hand over to the next');
  });

  it('reports shares that describe the recommended split', () => {
    const budget = 10 * TRILLION;
    const result = optimiseBudget(budget, DEFAULT_BUDGET_CHANNELS, targets, { chunks: 10, asOf: NOW });
    for (const allocation of result.recommended.allocations) {
      assert.ok(Math.abs(allocation.share - allocation.amount / budget) < 1e-9);
      assert.ok(allocation.shock > 0);
    }
  });

  it('produces an even split that really is even', () => {
    const budget = 9 * TRILLION;
    const result = optimiseBudget(budget, DEFAULT_BUDGET_CHANNELS, targets, { chunks: 4, asOf: NOW });
    const expected = budget / DEFAULT_BUDGET_CHANNELS.length;
    for (const allocation of result.evenSplit.allocations) {
      assert.ok(Math.abs(allocation.amount - expected) < 1e-6);
    }
  });

  it('carries the winning scenario so the impact can be inspected', () => {
    const result = optimiseBudget(5 * TRILLION, DEFAULT_BUDGET_CHANNELS, targets, { chunks: 6, asOf: NOW });
    assert.equal(result.recommended.scenario.impacts.length, targets.length);
    assert.ok(result.recommended.diraImpactScore > 0);
  });
});
