import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { compareRehearsals, rankingChanges, rehearseScenario } from '@/services/dira/rehearsal';
import { assessBehaviour } from '@/services/dira/behaviour';
import type { BehaviouralSignal } from '@/types/dira-behaviour';
import type { SimulationLever } from '@/services/dira/simulator';
import type { DiraTarget } from '@/types/dira';

const NOW = '2030-01-01';
const OPTS = { asOf: NOW, horizonYears: 20 };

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

function signal(overrides: Partial<BehaviouralSignal> = {}): BehaviouralSignal {
  return {
    nodeId: 'agriculture.productivity',
    intervention: 'Irrigation programme',
    agentCount: 200,
    rounds: 40,
    supportShare: 0.5,
    oppositionShare: 0.5,
    adoptionIntentShare: 0.5,
    salience: 1,
    polarisation: 0,
    provenance: 'simulated',
    ...overrides,
  };
}

const levers: SimulationLever[] = [{ nodeId: 'agriculture.productivity', change: 0.3, label: 'Yields up 30%' }];

describe('rehearseScenario', () => {
  it('is a no-op when no rehearsal data exists', () => {
    // A deployment without MiroFish must behave exactly as before.
    const result = rehearseScenario('irrigation', levers, targets, [], OPTS);
    assert.equal(result.planned.diraImpactScore, result.adjusted.diraImpactScore);
    assert.equal(result.behaviouralGap, 0);
    assert.equal(result.materiallyDifferent, false);
    assert.equal(result.behaviour.rehearsedCount, 0);
  });

  it('is a no-op when the population behaves exactly as assumed', () => {
    const result = rehearseScenario('irrigation', levers, targets, [assessBehaviour(signal())], OPTS);
    assert.ok(Math.abs(result.behaviouralGap) < 1e-9);
  });

  it('cuts the delivered plan when the population will not adopt', () => {
    const reluctant = assessBehaviour(signal({ adoptionIntentShare: 0.05, supportShare: 0.3, oppositionShare: 0.7 }));
    const result = rehearseScenario('irrigation', levers, targets, [reluctant], OPTS);

    assert.ok(result.adjusted.diraImpactScore < result.planned.diraImpactScore);
    assert.ok(result.behaviouralGap > 0);
    assert.ok(result.behaviour.meanRealisation < 1);
  });

  it('raises the delivered plan when the population is more enthusiastic than assumed', () => {
    const eager = assessBehaviour(signal({ adoptionIntentShare: 0.95, supportShare: 0.9, oppositionShare: 0.05 }));
    const result = rehearseScenario('irrigation', levers, targets, [eager], OPTS);

    assert.ok(result.adjusted.diraImpactScore > result.planned.diraImpactScore);
    assert.ok(result.behaviouralGap < 0);
  });

  it('keeps rehearsals that do not belong to this scenario out of the result', () => {
    const unrelated = assessBehaviour(signal({ nodeId: 'tourism.output', adoptionIntentShare: 0.05 }));
    const result = rehearseScenario('irrigation', levers, targets, [unrelated], OPTS);

    assert.equal(result.responses.length, 0);
    assert.equal(result.behaviouralGap, 0);
  });

  it('labels the adjusted run so the two cannot be confused', () => {
    const result = rehearseScenario('irrigation', levers, targets, [assessBehaviour(signal())], OPTS);
    assert.equal(result.planned.name, 'irrigation');
    assert.match(result.adjusted.name, /behaviourally adjusted/);
  });

  it('flags only gaps big enough to change a decision', () => {
    const tiny = assessBehaviour(signal({ adoptionIntentShare: 0.5, agentCount: 4, rounds: 2 }));
    assert.equal(rehearseScenario('irrigation', levers, targets, [tiny], OPTS).materiallyDifferent, false);
  });
});

describe('compareRehearsals', () => {
  it('ranks on what will actually be delivered, not on what was planned', () => {
    // A big intervention nobody adopts, against a smaller one they will.
    const bigButIgnored = rehearseScenario(
      'big',
      [{ nodeId: 'agriculture.productivity', change: 0.5 }],
      targets,
      [assessBehaviour(signal({ adoptionIntentShare: 0.02, supportShare: 0.1, oppositionShare: 0.9 }))],
      OPTS,
    );
    const smallButAdopted = rehearseScenario(
      'small',
      [{ nodeId: 'agriculture.productivity', change: 0.35 }],
      targets,
      [assessBehaviour(signal({ adoptionIntentShare: 0.95, supportShare: 0.95, oppositionShare: 0.02 }))],
      OPTS,
    );

    assert.ok(
      bigButIgnored.planned.diraImpactScore > smallButAdopted.planned.diraImpactScore,
      'the big intervention should look better on the twin alone',
    );
    assert.deepEqual(
      compareRehearsals([bigButIgnored, smallButAdopted]).map(scenario => scenario.name),
      ['small', 'big'],
      'once behaviour is priced in, the adopted intervention should win',
    );
  });
});

describe('rankingChanges', () => {
  it('reports nothing when behaviour does not reorder the options', () => {
    const a = rehearseScenario('a', [{ nodeId: 'agriculture.productivity', change: 0.5 }], targets, [], OPTS);
    const b = rehearseScenario('b', [{ nodeId: 'agriculture.productivity', change: 0.2 }], targets, [], OPTS);
    assert.deepEqual(rankingChanges([a, b]), []);
  });

  it('surfaces the plans whose ranking behaviour overturns', () => {
    const bigButIgnored = rehearseScenario(
      'big',
      [{ nodeId: 'agriculture.productivity', change: 0.5 }],
      targets,
      [assessBehaviour(signal({ adoptionIntentShare: 0.02, supportShare: 0.1, oppositionShare: 0.9 }))],
      OPTS,
    );
    const smallButAdopted = rehearseScenario(
      'small',
      [{ nodeId: 'agriculture.productivity', change: 0.35 }],
      targets,
      [assessBehaviour(signal({ adoptionIntentShare: 0.95, supportShare: 0.95, oppositionShare: 0.02 }))],
      OPTS,
    );

    const changes = rankingChanges([bigButIgnored, smallButAdopted]);
    assert.equal(changes.length, 2);
    assert.equal(changes.find(change => change.name === 'small')?.movement, 1);
    assert.equal(changes.find(change => change.name === 'big')?.movement, -1);
  });
});
