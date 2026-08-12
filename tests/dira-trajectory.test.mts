import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  arrivalProbability,
  assessTarget,
  assessVision,
  normalCdf,
  progressFraction,
  requiredValueAt,
  yearsBetween,
} from '@/services/dira/trajectory';
import type { DiraTarget, Observation } from '@/services/dira/types';

const BASELINE_DATE = '2025-12-31';
const TARGET_DATE = '2050-12-31';
/** Exactly halfway between baseline and target. */
const MIDPOINT = '2038-06-30';

function makeTarget(overrides: Partial<DiraTarget> = {}): DiraTarget {
  return {
    id: 'test-target',
    goalId: 'goal-test',
    label: 'Test target',
    labelSw: 'Lengo la majaribio',
    unit: 'units',
    direction: 'increase',
    growth: 'compound',
    baseline: { value: 100, asOf: BASELINE_DATE, provenance: 'official' },
    targetValue: 200,
    targetDate: TARGET_DATE,
    driverNodes: ['gdp.total'],
    nowcastProxies: [],
    citation: 'test',
    ...overrides,
  };
}

function observation(value: number, asOf: string, provenance: Observation['provenance'] = 'official'): Observation {
  return { value, asOf, provenance };
}

describe('yearsBetween', () => {
  it('measures the Vision horizon as 25 years', () => {
    assert.ok(Math.abs(yearsBetween(BASELINE_DATE, TARGET_DATE) - 25) < 0.01);
  });

  it('is negative when the dates are reversed', () => {
    assert.ok(yearsBetween(TARGET_DATE, BASELINE_DATE) < 0);
  });
});

describe('requiredValueAt', () => {
  it('interpolates compound targets geometrically', () => {
    const target = makeTarget();
    // Halfway to a doubling should be sqrt(2), not 1.5.
    assert.ok(Math.abs(requiredValueAt(target, MIDPOINT) - 100 * Math.SQRT2) < 0.5);
  });

  it('interpolates linear targets arithmetically', () => {
    const target = makeTarget({ growth: 'linear' });
    assert.ok(Math.abs(requiredValueAt(target, MIDPOINT) - 150) < 0.5);
  });

  it('returns the baseline before the baseline date and the target after the deadline', () => {
    const target = makeTarget();
    assert.equal(requiredValueAt(target, '2020-01-01'), 100);
    assert.equal(requiredValueAt(target, '2060-01-01'), 200);
  });

  it('falls back to a linear path when a compound path is undefined', () => {
    // Extreme poverty heads to zero; a geometric path can never arrive.
    const poverty = makeTarget({ growth: 'compound', baseline: { value: 26, asOf: BASELINE_DATE, provenance: 'official' }, targetValue: 0 });
    assert.ok(Math.abs(requiredValueAt(poverty, MIDPOINT) - 13) < 0.1);
  });
});

describe('progressFraction', () => {
  it('scores an increasing target', () => {
    assert.equal(progressFraction(makeTarget(), 150), 0.5);
  });

  it('scores a decreasing target in the same direction', () => {
    const poverty = makeTarget({ direction: 'decrease', growth: 'linear', baseline: { value: 26, asOf: BASELINE_DATE, provenance: 'official' }, targetValue: 0 });
    assert.equal(progressFraction(poverty, 13), 0.5);
  });

  it('reports negative progress when moving away from the target', () => {
    assert.ok(progressFraction(makeTarget(), 90) < 0);
  });
});

describe('normalCdf', () => {
  it('is 0.5 at the mean and symmetric about it', () => {
    assert.ok(Math.abs(normalCdf(0) - 0.5) < 1e-6);
    assert.ok(Math.abs(normalCdf(1) + normalCdf(-1) - 1) < 1e-6);
  });

  it('matches known quantiles', () => {
    assert.ok(Math.abs(normalCdf(1.96) - 0.975) < 1e-3);
    assert.ok(Math.abs(normalCdf(-1.645) - 0.05) < 1e-3);
  });
});

describe('arrivalProbability', () => {
  it('is even money for a projection that lands exactly on target', () => {
    assert.ok(Math.abs(arrivalProbability(1, 25, 25) - 0.5) < 1e-6);
  });

  it('rises above even money for a projection that overshoots', () => {
    assert.ok(arrivalProbability(1.3, 25, 25) > 0.5);
  });

  it('collapses to a certainty once the deadline arrives', () => {
    assert.equal(arrivalProbability(1.2, 0, 25), 1);
    assert.equal(arrivalProbability(0.8, 0, 25), 0);
  });

  it('is more forgiving of the same shortfall when more time remains', () => {
    const early = arrivalProbability(0.8, 25, 25);
    const late = arrivalProbability(0.8, 2, 25);
    assert.ok(early > late, 'a shortfall with 25 years left should be likelier to recover than with 2');
  });
});

describe('assessTarget', () => {
  it('reports no-data rather than guessing when there is no observation', () => {
    const assessment = assessTarget(makeTarget(), MIDPOINT);
    assert.equal(assessment.status, 'no-data');
    assert.equal(assessment.current, null);
    assert.equal(assessment.probability, 0);
  });

  it('calls a target sitting exactly on its required path on-track', () => {
    const target = makeTarget({ latest: observation(100 * Math.SQRT2, MIDPOINT) });
    const assessment = assessTarget(target, MIDPOINT);
    assert.equal(assessment.status, 'on-track');
    assert.ok(Math.abs(assessment.variancePct) < 0.5);
  });

  it('calls a badly lagging target off-track', () => {
    const target = makeTarget({ latest: observation(110, MIDPOINT) });
    const assessment = assessTarget(target, MIDPOINT);
    assert.equal(assessment.status, 'off-track');
    assert.ok(assessment.variancePct < 0);
    assert.ok(assessment.gap < 0);
  });

  it('marks a target that has arrived as achieved', () => {
    const target = makeTarget({ latest: observation(210, MIDPOINT) });
    assert.equal(assessTarget(target, MIDPOINT).status, 'achieved');
  });

  it('computes the realised CAGR of a compound target', () => {
    // 100 -> 200 over 25 years is 2^(1/25) - 1 ≈ 2.81%/yr.
    const target = makeTarget({ latest: observation(200, TARGET_DATE) });
    const assessment = assessTarget(target, TARGET_DATE);
    assert.ok(Math.abs(assessment.achievedRate - (2 ** (1 / 25) - 1)) < 1e-4);
  });

  it('signs the gap by progress direction, not by raw value', () => {
    // A poverty rate below its required path is ahead, so the gap is positive.
    const poverty = makeTarget({
      direction: 'decrease',
      growth: 'linear',
      baseline: { value: 26, asOf: BASELINE_DATE, provenance: 'official' },
      targetValue: 0,
      latest: observation(10, MIDPOINT),
    });
    const assessment = assessTarget(poverty, MIDPOINT);
    assert.ok(assessment.gap > 0, 'beating a decreasing target should register as ahead');
    assert.equal(assessment.status, 'on-track');
  });

  it('requires acceleration when the pace achieved is short of the pace needed', () => {
    const target = makeTarget({ latest: observation(110, MIDPOINT) });
    const assessment = assessTarget(target, MIDPOINT);
    assert.ok(assessment.accelerationNeeded > 0);
    assert.ok(assessment.projectedShortfall > 0);
  });

  it('refuses to annualise a pace from too short a window', () => {
    // One day after the baseline, a 5% move implies an absurd CAGR. Trusting it
    // would project a nonsense 2050 value and saturate the probability at 1.
    const target = makeTarget({ latest: observation(105, '2026-01-01') });
    const assessment = assessTarget(target, '2026-01-01');

    assert.equal(assessment.paceMeasurable, false);
    assert.ok(assessment.projectedValue < 1000, 'projection must not explode on a one-day window');
    assert.ok(assessment.probability > 0 && assessment.probability < 1);
  });

  it('measures pace once enough history exists', () => {
    const target = makeTarget({ latest: observation(120, '2029-12-31') });
    const assessment = assessTarget(target, '2029-12-31');
    assert.equal(assessment.paceMeasurable, true);
    // 100 -> 120 over 4 years is about 4.66%/yr.
    assert.ok(Math.abs(assessment.achievedRate - (1.2 ** 0.25 - 1)) < 1e-4);
  });

  it('carries the provenance of the observation it used', () => {
    const target = makeTarget({ latest: observation(140, MIDPOINT, 'nowcast') });
    assert.equal(assessTarget(target, MIDPOINT).provenance, 'nowcast');
  });
});

describe('assessVision', () => {
  it('reports no-data when nothing is measurable', () => {
    const vision = assessVision([makeTarget(), makeTarget({ id: 'b' })], MIDPOINT);
    assert.equal(vision.status, 'no-data');
    assert.equal(vision.counts['no-data'], 2);
  });

  it('averages progress across measurable targets and ignores unmeasurable ones', () => {
    const vision = assessVision(
      [
        makeTarget({ id: 'a', growth: 'linear', latest: observation(150, MIDPOINT) }),
        makeTarget({ id: 'b', growth: 'linear', latest: observation(125, MIDPOINT) }),
        makeTarget({ id: 'c' }),
      ],
      MIDPOINT,
    );
    // 50% and 25% progress -> 37.5% overall, with the no-data target excluded.
    assert.ok(Math.abs(vision.overallProgressPct - 37.5) < 0.1);
    assert.equal(vision.counts['no-data'], 1);
  });

  it('measures how much of the picture is modelled rather than official', () => {
    const vision = assessVision(
      [
        makeTarget({ id: 'a', latest: observation(140, MIDPOINT, 'official') }),
        makeTarget({ id: 'b', latest: observation(140, MIDPOINT, 'nowcast') }),
        makeTarget({ id: 'c', latest: observation(140, MIDPOINT, 'seed-estimate') }),
      ],
      MIDPOINT,
    );
    assert.ok(Math.abs(vision.modelledShare - 2 / 3) < 1e-9);
  });
});
