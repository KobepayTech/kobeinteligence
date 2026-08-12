import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { compareScenarios, leverFromPhysicalUnits, propagate, simulate } from '@/services/dira/simulator';
import { TWIN_EDGES, TWIN_NODES, getOutgoingEdges } from '@/config/dira/twin';
import type { DiraTarget } from '@/services/dira/types';

const NOW = '2026-01-01';

function makeTarget(overrides: Partial<DiraTarget> = {}): DiraTarget {
  return {
    id: 'test-target',
    goalId: 'goal-test',
    label: 'Test target',
    labelSw: 'Lengo',
    unit: 'units',
    direction: 'increase',
    growth: 'compound',
    baseline: { value: 100, asOf: '2025-12-31', provenance: 'official' },
    targetValue: 200,
    targetDate: '2050-12-31',
    driverNodes: ['gdp.total'],
    nowcastProxies: [],
    latest: { value: 105, asOf: NOW, provenance: 'official' },
    citation: 'test',
    ...overrides,
  };
}

describe('twin graph integrity', () => {
  it('references only declared nodes on both ends of every edge', () => {
    const ids = new Set(TWIN_NODES.map(node => node.id));
    for (const edge of TWIN_EDGES) {
      assert.ok(ids.has(edge.from), `unknown edge source: ${edge.from}`);
      assert.ok(ids.has(edge.to), `unknown edge target: ${edge.to}`);
    }
  });

  it('gives every edge a rationale, so no coefficient is unexplained', () => {
    for (const edge of TWIN_EDGES) {
      assert.ok(edge.rationale.length > 10, `${edge.from} -> ${edge.to} needs a rationale`);
    }
  });

  it('keeps elasticities within a plausible band', () => {
    for (const edge of TWIN_EDGES) {
      assert.ok(Math.abs(edge.elasticity) <= 1.0, `${edge.from} -> ${edge.to} elasticity out of band`);
      assert.ok(edge.lagYears >= 0, `${edge.from} -> ${edge.to} has a negative lag`);
    }
  });

  it('returns no edges for an unknown node', () => {
    assert.equal(getOutgoingEdges('does.not.exist').length, 0);
  });
});

describe('propagate', () => {
  it('applies the lever at its own node', () => {
    const { effects } = propagate([{ nodeId: 'energy.generation', change: 0.1 }], 10);
    assert.ok(Math.abs((effects['energy.generation'] ?? 0) - 0.1) < 1e-9);
  });

  it('scales a single-hop effect by the edge elasticity', () => {
    // energy.generation -> energy.consumption_per_capita has elasticity 0.9 and
    // a 2-year lag, fully realised over a 10-year horizon.
    const { effects } = propagate([{ nodeId: 'energy.generation', change: 0.1 }], 10);
    assert.ok(Math.abs((effects['energy.consumption_per_capita'] ?? 0) - 0.09) < 1e-9);
  });

  it('delivers only part of a lagged effect inside a short horizon', () => {
    // A 2-year lag assessed over 1 year is half delivered.
    const { effects } = propagate([{ nodeId: 'energy.generation', change: 0.1 }], 1);
    assert.ok(Math.abs((effects['energy.consumption_per_capita'] ?? 0) - 0.045) < 1e-9);
  });

  it('delivers nothing over a zero horizon', () => {
    const { effects } = propagate([{ nodeId: 'energy.generation', change: 0.1 }], 0);
    assert.equal(effects['energy.consumption_per_capita'] ?? 0, 0);
  });

  it('propagates a negative shock as a negative effect', () => {
    const { effects } = propagate([{ nodeId: 'energy.generation', change: -0.1 }], 10);
    assert.ok((effects['energy.consumption_per_capita'] ?? 0) < 0);
  });

  it('carries a sign flip across a negative edge', () => {
    // Freight capacity lowers logistics cost, which raises the farm-gate price.
    const { effects } = propagate([{ nodeId: 'transport.freight_capacity', change: 0.2 }], 15);
    assert.ok((effects['transport.logistics_cost'] ?? 0) < 0, 'more capacity should cut cost');
    assert.ok((effects['agriculture.farmgate_price'] ?? 0) > 0, 'cheaper haulage should raise farm-gate prices');
  });

  it('terminates on a graph containing feedback loops', () => {
    // tax revenue -> energy -> manufacturing -> GDP -> tax revenue is a cycle.
    const { effects } = propagate([{ nodeId: 'revenue.tax', change: 0.1 }], 25);
    for (const [nodeId, value] of Object.entries(effects)) {
      assert.ok(Number.isFinite(value), `${nodeId} diverged to ${value}`);
      assert.ok(Math.abs(value) < 10, `${nodeId} blew up to ${value}`);
    }
  });

  it('reaches the macro aggregates from a sector lever', () => {
    const { effects } = propagate([{ nodeId: 'agriculture.productivity', change: 0.3 }], 25);
    assert.ok((effects['agriculture.output'] ?? 0) > 0);
    assert.ok((effects['gdp.total'] ?? 0) > 0);
    assert.ok((effects['poverty.rate'] ?? 0) < 0, 'a farm productivity gain should reduce poverty');
  });

  it('ignores unknown nodes and zero-size levers', () => {
    assert.deepEqual(propagate([{ nodeId: 'nope', change: 0.5 }], 10).effects, {});
    assert.deepEqual(propagate([{ nodeId: 'energy.generation', change: 0 }], 10).effects, {});
  });

  it('adds the effects of multiple levers', () => {
    const single = propagate([{ nodeId: 'energy.generation', change: 0.1 }], 10);
    const doubled = propagate(
      [
        { nodeId: 'energy.generation', change: 0.1 },
        { nodeId: 'energy.generation', change: 0.1 },
      ],
      10,
    );
    assert.ok(
      Math.abs((doubled.effects['energy.consumption_per_capita'] ?? 0) - 2 * (single.effects['energy.consumption_per_capita'] ?? 0)) < 1e-9,
    );
  });

  it('records the causal path behind an effect', () => {
    const { paths } = propagate([{ nodeId: 'energy.generation', change: 0.1 }], 10);
    const path = paths.find(candidate => candidate.nodes.at(-1) === 'energy.consumption_per_capita');
    assert.deepEqual(path?.nodes, ['energy.generation', 'energy.consumption_per_capita']);
  });
});

describe('simulate', () => {
  it('leaves targets untouched when there are no levers', () => {
    const result = simulate('baseline', [], [makeTarget()], { asOf: NOW, horizonYears: 25 });
    assert.equal(result.impacts[0]?.effect, 0);
    assert.equal(result.diraImpactScore, 0);
  });

  it('raises both the projection and the probability under a positive shock', () => {
    const result = simulate(
      'more power',
      [{ nodeId: 'energy.generation', change: 0.5 }],
      [makeTarget()],
      { asOf: NOW, horizonYears: 25 },
    );
    const impact = result.impacts[0];
    assert.ok(impact !== undefined);
    assert.ok(impact.scenarioProjection > impact.baselineProjection);
    assert.ok(impact.probabilityDelta > 0);
  });

  it('clamps a simulated value to the indicator’s natural bounds', () => {
    // A share of population cannot exceed 100% however large the shock.
    const ict = makeTarget({
      id: 'ict-usage',
      unit: '% of population',
      growth: 'linear',
      baseline: { value: 35, asOf: '2025-12-31', provenance: 'official' },
      targetValue: 70,
      valueMin: 0,
      valueMax: 100,
      driverNodes: ['digital.adoption'],
      latest: { value: 40, asOf: NOW, provenance: 'official' },
    });
    const result = simulate('mass adoption', [{ nodeId: 'digital.adoption', change: 5 }], [ict], {
      asOf: NOW,
      horizonYears: 25,
    });
    assert.ok((result.impacts[0]?.scenarioProjection ?? 0) <= 100);
  });

  it('attaches the causal paths that explain each impact', () => {
    const result = simulate(
      'more power',
      [{ nodeId: 'energy.generation', change: 0.5 }],
      [makeTarget()],
      { asOf: NOW, horizonYears: 25 },
    );
    const explanation = result.impacts[0]?.explanation ?? [];
    assert.ok(explanation.length > 0);
    assert.ok(explanation.every(path => path.nodes.at(-1) === 'gdp.total'));
  });

  it('ranks a larger intervention above a smaller one', () => {
    const targets = [makeTarget()];
    const small = simulate('small', [{ nodeId: 'energy.generation', change: 0.1 }], targets, { asOf: NOW, horizonYears: 25 });
    const large = simulate('large', [{ nodeId: 'energy.generation', change: 0.5 }], targets, { asOf: NOW, horizonYears: 25 });
    assert.deepEqual(
      compareScenarios([small, large]).map(scenario => scenario.name),
      ['large', 'small'],
    );
  });
});

describe('leverFromPhysicalUnits', () => {
  it('converts added capacity into a percentage shock', () => {
    // 5,000 MW added to a 4,000 MW system is a 125% increase.
    const lever = leverFromPhysicalUnits('energy.generation', 5000, 4000);
    assert.ok(Math.abs(lever.change - 1.25) < 1e-9);
  });

  it('returns a null lever rather than dividing by zero', () => {
    assert.equal(leverFromPhysicalUnits('energy.generation', 5000, 0).change, 0);
  });
});
