import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MONTHLY_CYCLE,
  arrivalYearAtCurrentPace,
  compareRuns,
  currentStage,
  detectRisks,
  runMonthlyCycle,
} from '@/services/dira/cycle';
import { assessTarget } from '@/services/dira/trajectory';
import type { DiraTarget } from '@/services/dira/types';

const NOW = '2035-06-15';

function makeTarget(overrides: Partial<DiraTarget> = {}): DiraTarget {
  return {
    id: 'test-target',
    goalId: 'goal-test',
    label: 'Test target',
    labelSw: 'Lengo',
    unit: 'units',
    direction: 'increase',
    growth: 'linear',
    baseline: { value: 10, asOf: '2025-12-31', provenance: 'official' },
    targetValue: 50,
    targetDate: '2050-12-31',
    driverNodes: ['gdp.total'],
    nowcastProxies: [],
    citation: 'test',
    ...overrides,
  };
}

describe('monthly cycle calendar', () => {
  it('runs its stages in order and ends with the report', () => {
    for (let index = 1; index < MONTHLY_CYCLE.length; index += 1) {
      assert.ok((MONTHLY_CYCLE[index]?.startDay ?? 0) >= (MONTHLY_CYCLE[index - 1]?.startDay ?? 0));
    }
    assert.equal(MONTHLY_CYCLE.at(-1)?.id, 'report');
  });

  it('locates the stage a date falls in', () => {
    assert.equal(currentStage(new Date('2030-03-02T00:00:00Z'))?.id, 'collect');
    assert.equal(currentStage(new Date('2030-03-15T00:00:00Z'))?.id, 'report');
  });

  it('returns nothing outside the cycle window', () => {
    assert.equal(currentStage(new Date('2030-03-28T00:00:00Z')), undefined);
  });
});

describe('arrivalYearAtCurrentPace', () => {
  it('extrapolates a linear pace to an arrival year', () => {
    // 10 -> 20 over 5 years is 2 units/yr; 30 more units takes 15 more years.
    const target = makeTarget({ latest: { value: 20, asOf: '2030-12-31', provenance: 'official' } });
    const assessment = assessTarget(target, '2030-12-31');
    assert.equal(arrivalYearAtCurrentPace(target, assessment), 2045);
  });

  it('extrapolates a compound pace', () => {
    // Doubling every 10 years: 100 reaches 200 by 2035, so 400 arrives in 2045.
    const target = makeTarget({
      growth: 'compound',
      baseline: { value: 100, asOf: '2025-12-31', provenance: 'official' },
      targetValue: 400,
      latest: { value: 200, asOf: '2035-12-31', provenance: 'official' },
    });
    const assessment = assessTarget(target, '2035-12-31');
    assert.equal(arrivalYearAtCurrentPace(target, assessment), 2045);
  });

  it('says never rather than inventing a year when progress has stalled', () => {
    const target = makeTarget({ latest: { value: 10, asOf: '2035-12-31', provenance: 'official' } });
    const assessment = assessTarget(target, '2035-12-31');
    assert.equal(arrivalYearAtCurrentPace(target, assessment), null);
  });

  it('says never when the indicator is moving away from the target', () => {
    const target = makeTarget({ latest: { value: 5, asOf: '2035-12-31', provenance: 'official' } });
    const assessment = assessTarget(target, '2035-12-31');
    assert.equal(arrivalYearAtCurrentPace(target, assessment), null);
  });

  it('returns nothing without an observation', () => {
    const target = makeTarget();
    assert.equal(arrivalYearAtCurrentPace(target, assessTarget(target, NOW)), null);
  });
});

describe('detectRisks', () => {
  it('flags a badly lagging target and grades it by probability', () => {
    const target = makeTarget({ latest: { value: 11, asOf: NOW, provenance: 'official' } });
    const risks = detectRisks([target], NOW);
    assert.equal(risks.length, 1);
    assert.equal(risks[0]?.severity, 'critical');
    assert.ok((risks[0]?.probability ?? 1) < 0.25);
    assert.match(risks[0]?.summary ?? '', /behind/);
  });

  it('leaves a target that is comfortably ahead alone', () => {
    const target = makeTarget({ latest: { value: 45, asOf: NOW, provenance: 'official' } });
    assert.deepEqual(detectRisks([target], NOW), []);
  });

  it('ignores targets with no data at all', () => {
    assert.deepEqual(detectRisks([makeTarget()], NOW), []);
  });

  it('orders the most severe risks first', () => {
    const risks = detectRisks(
      [
        makeTarget({ id: 'bad', latest: { value: 11, asOf: NOW, provenance: 'official' } }),
        makeTarget({ id: 'worse', latest: { value: 10.2, asOf: NOW, provenance: 'official' } }),
      ],
      NOW,
    );
    assert.ok((risks[0]?.probability ?? 1) <= (risks[1]?.probability ?? 1));
  });
});

describe('compareRuns', () => {
  it('reports every target as unchanged on the first run', () => {
    const current = [assessTarget(makeTarget({ latest: { value: 25, asOf: NOW, provenance: 'official' } }), NOW)];
    assert.equal(compareRuns([], current)[0]?.direction, 'unchanged');
  });

  it('detects improvement and deterioration', () => {
    const target = makeTarget();
    const behind = assessTarget({ ...target, latest: { value: 15, asOf: NOW, provenance: 'official' } }, NOW);
    const ahead = assessTarget({ ...target, latest: { value: 30, asOf: NOW, provenance: 'official' } }, NOW);

    assert.equal(compareRuns([behind], [ahead])[0]?.direction, 'improving');
    assert.equal(compareRuns([ahead], [behind])[0]?.direction, 'deteriorating');
  });

  it('treats movement inside the deadband as noise, not progress', () => {
    const target = makeTarget();
    const before = assessTarget({ ...target, latest: { value: 25, asOf: NOW, provenance: 'official' } }, NOW);
    const after = assessTarget({ ...target, latest: { value: 25.01, asOf: NOW, provenance: 'official' } }, NOW);
    assert.equal(compareRuns([before], [after])[0]?.direction, 'unchanged');
  });
});

describe('runMonthlyCycle', () => {
  const targets = [
    makeTarget({ id: 'gdp-total', label: 'GDP', latest: { value: 20, asOf: NOW, provenance: 'seed-estimate' } }),
    makeTarget({ id: 'other', latest: { value: 30, asOf: NOW, provenance: 'official' } }),
  ];

  it('produces a dated report with a bounded headline score', () => {
    const report = runMonthlyCycle(targets, { asOf: NOW });
    assert.equal(report.period, '2035-06');
    assert.ok(report.trajectoryScore >= 0 && report.trajectoryScore <= 100);
  });

  it('counts every target as unchanged when there is no previous run', () => {
    const report = runMonthlyCycle(targets, { asOf: NOW });
    assert.equal(report.movements.unchanged, targets.length);
    assert.equal(report.movements.improving, 0);
  });

  it('detects movement against a previous run', () => {
    const previous = [assessTarget(makeTarget({ id: 'gdp-total', latest: { value: 12, asOf: NOW, provenance: 'seed-estimate' } }), NOW)];
    const report = runMonthlyCycle(targets, { asOf: NOW, previousAssessments: previous });
    assert.ok(report.movements.improving >= 1);
  });

  it('surfaces the GDP target separately for the headline', () => {
    const report = runMonthlyCycle(targets, { asOf: NOW });
    assert.ok(report.gdpProjection2050 > 0);
    assert.ok(report.gdpTargetProbability >= 0 && report.gdpTargetProbability <= 1);
  });

  it('reports how much of the picture is modelled rather than official', () => {
    const report = runMonthlyCycle(targets, { asOf: NOW });
    assert.ok(Math.abs(report.modelledShare - 0.5) < 1e-9);
  });

  it('includes detected risks and opportunities', () => {
    const report = runMonthlyCycle(targets, { asOf: NOW });
    assert.ok(Array.isArray(report.risks));
    assert.ok(report.opportunities.length > 0);
    assert.ok(report.opportunities.length <= 20);
  });
});
