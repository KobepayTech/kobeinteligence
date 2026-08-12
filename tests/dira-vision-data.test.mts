import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIRA_BASELINE_DATE,
  DIRA_GOALS,
  DIRA_SECTORS,
  DIRA_STRATEGIC_DRIVERS,
  DIRA_TARGET_DATE,
  DIRA_TARGETS,
  getDiraTarget,
  getTargetsForGoal,
} from '@/config/dira/vision';
import { TWIN_NODES } from '@/config/dira/twin';
import { MEASURED_PROVENANCES } from '@/services/dira/types';

describe('Dira 2050 targets', () => {
  it('encodes every quantified target from the Vision', () => {
    const required = [
      'gdp-total',
      'gdp-per-capita',
      'extreme-poverty',
      'life-expectancy',
      'higher-education',
      'formal-employment',
      'electricity-per-capita',
      'ict-usage',
      'digital-government',
      'food-production',
    ];
    for (const id of required) {
      assert.ok(getDiraTarget(id), `missing Dira 2050 target: ${id}`);
    }
  });

  it('uses unique target ids', () => {
    assert.equal(new Set(DIRA_TARGETS.map(target => target.id)).size, DIRA_TARGETS.length);
  });

  it('carries the headline 2050 values stated in the Vision', () => {
    assert.equal(getDiraTarget('gdp-total')?.targetValue, 1_000_000_000_000);
    assert.equal(getDiraTarget('gdp-per-capita')?.targetValue, 7_000);
    assert.equal(getDiraTarget('life-expectancy')?.targetValue, 75);
    assert.equal(getDiraTarget('higher-education')?.targetValue, 25);
    assert.equal(getDiraTarget('formal-employment')?.targetValue, 50);
    assert.equal(getDiraTarget('electricity-per-capita')?.targetValue, 3_000);
    assert.equal(getDiraTarget('ict-usage')?.targetValue, 70);
    assert.equal(getDiraTarget('digital-government')?.targetValue, 80);
    assert.equal(getDiraTarget('extreme-poverty')?.targetValue, 0);
  });

  it('runs every target to the 2050 deadline from the 2025 baseline', () => {
    for (const target of DIRA_TARGETS) {
      assert.equal(target.targetDate, DIRA_TARGET_DATE, `${target.id} has the wrong deadline`);
      assert.equal(target.baseline.asOf, DIRA_BASELINE_DATE, `${target.id} has the wrong baseline date`);
    }
  });

  it('points every target at a driver node the twin knows about', () => {
    const ids = new Set(TWIN_NODES.map(node => node.id));
    for (const target of DIRA_TARGETS) {
      assert.ok(target.driverNodes.length > 0, `${target.id} has no driver node`);
      for (const nodeId of target.driverNodes) {
        assert.ok(ids.has(nodeId), `${target.id} points at unknown node ${nodeId}`);
      }
    }
  });

  it('gives every target a citation and a Kiswahili label', () => {
    for (const target of DIRA_TARGETS) {
      assert.ok(target.citation.length > 0, `${target.id} has no citation`);
      assert.ok(target.labelSw.length > 0, `${target.id} has no Kiswahili label`);
    }
  });

  it('bounds every percentage target so simulations cannot exceed 100%', () => {
    for (const target of DIRA_TARGETS) {
      if (!target.unit.includes('%')) continue;
      assert.equal(target.valueMin, 0, `${target.id} needs a lower bound`);
      assert.equal(target.valueMax, 100, `${target.id} needs an upper bound`);
    }
  });

  it('gives decreasing targets a linear path, since a compound one never arrives at zero', () => {
    for (const target of DIRA_TARGETS) {
      if (target.targetValue !== 0) continue;
      assert.equal(target.growth, 'linear', `${target.id} cannot reach zero on a compound path`);
    }
  });

  it('directs each target the way its numbers actually move', () => {
    for (const target of DIRA_TARGETS) {
      const rising = target.targetValue > target.baseline.value;
      assert.equal(
        target.direction,
        rising ? 'increase' : 'decrease',
        `${target.id} direction contradicts its baseline and target`,
      );
    }
  });
});

describe('nowcast proxy definitions', () => {
  it('gives every target at least one proxy with a positive weight', () => {
    for (const target of DIRA_TARGETS) {
      assert.ok(target.nowcastProxies.length > 0, `${target.id} has no nowcast proxies`);
      for (const proxy of target.nowcastProxies) {
        assert.ok(proxy.weight > 0, `${target.id}/${proxy.id} has a non-positive weight`);
        assert.ok(proxy.publicationLagDays > 0, `${target.id}/${proxy.id} has no publication lag`);
      }
    }
  });

  it('uses unique proxy ids within each target', () => {
    for (const target of DIRA_TARGETS) {
      const ids = target.nowcastProxies.map(proxy => proxy.id);
      assert.equal(new Set(ids).size, ids.length, `${target.id} repeats a proxy id`);
    }
  });

  it('signs poverty proxies so that a stronger economy lowers poverty', () => {
    const poverty = getDiraTarget('extreme-poverty');
    const employment = poverty?.nowcastProxies.find(proxy => proxy.id === 'employment');
    const prices = poverty?.nowcastProxies.find(proxy => proxy.id === 'consumer-prices');
    assert.ok((employment?.elasticity ?? 0) < 0, 'more employment should reduce poverty');
    assert.ok((prices?.elasticity ?? 0) > 0, 'higher prices should raise poverty');
  });
});

describe('data provenance discipline', () => {
  it('never labels a placeholder baseline as an official statistic', () => {
    for (const target of DIRA_TARGETS) {
      if (!MEASURED_PROVENANCES.includes(target.baseline.provenance)) {
        assert.ok(
          target.baseline.source && /placeholder|replace|index base/i.test(target.baseline.source),
          `${target.id} baseline is unofficial but does not say so in its source`,
        );
      }
    }
  });

  it('marks goal wording that has not been verified against the source document', () => {
    for (const goal of DIRA_GOALS) {
      assert.equal(typeof goal.officialWordingVerified, 'boolean');
    }
  });
});

describe('strategic drivers and sectors', () => {
  it('names the five strategic drivers Dira 2050 identifies', () => {
    assert.equal(DIRA_STRATEGIC_DRIVERS.length, 5);
  });

  it('anchors every driver and sector to a real twin node', () => {
    const ids = new Set(TWIN_NODES.map(node => node.id));
    for (const driver of DIRA_STRATEGIC_DRIVERS) {
      assert.ok(ids.has(driver.primaryNode), `${driver.id} points at unknown node ${driver.primaryNode}`);
    }
    for (const sector of DIRA_SECTORS) {
      assert.ok(ids.has(sector.primaryNode), `${sector.id} points at unknown node ${sector.primaryNode}`);
    }
  });

  it('keeps sector GDP shares as a plausible decomposition of the economy', () => {
    const total = DIRA_SECTORS.reduce((sum, sector) => sum + sector.gdpShare, 0);
    assert.ok(total > 0.9 && total <= 1.05, `sector shares sum to ${total}, which is not a whole economy`);
    for (const sector of DIRA_SECTORS) {
      assert.ok(sector.gdpShare > 0 && sector.gdpShare < 1);
    }
  });
});

describe('goal grouping', () => {
  it('assigns every target to a declared goal', () => {
    const goalIds = new Set(DIRA_GOALS.map(goal => goal.id));
    for (const target of DIRA_TARGETS) {
      assert.ok(goalIds.has(target.goalId), `${target.id} belongs to unknown goal ${target.goalId}`);
    }
  });

  it('gives every goal at least one target', () => {
    for (const goal of DIRA_GOALS) {
      assert.ok(getTargetsForGoal(goal.id).length > 0, `${goal.id} has no targets`);
    }
  });
});
