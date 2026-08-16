import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  NEUTRAL_REALISATION,
  assessBehaviour,
  modulateLevers,
  resistanceRisk,
  signalConfidence,
  summariseBehaviour,
} from '@/services/dira/behaviour';
import type { BehaviouralSignal } from '@/types/dira-behaviour';
import type { SimulationLever } from '@/services/dira/simulator';

/** A signal that behaves exactly as the twin already assumes. */
function neutralSignal(overrides: Partial<BehaviouralSignal> = {}): BehaviouralSignal {
  return {
    nodeId: 'agroprocessing.capacity',
    intervention: 'Cold chain expansion',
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

describe('signalConfidence', () => {
  it('is full for a large, long, converged rehearsal', () => {
    assert.equal(signalConfidence(neutralSignal()), 1);
  });

  it('discounts a small population', () => {
    assert.ok(signalConfidence(neutralSignal({ agentCount: 20 })) < 0.4);
  });

  it('discounts a rehearsal that was cut short', () => {
    assert.ok(signalConfidence(neutralSignal({ rounds: 5 })) < 0.2);
  });

  it('discounts a population that never converged', () => {
    const converged = signalConfidence(neutralSignal({ polarisation: 0 }));
    const split = signalConfidence(neutralSignal({ polarisation: 1 }));
    assert.ok(split < converged);
    assert.ok(Math.abs(split - 0.5) < 1e-9, 'full polarisation should halve confidence');
  });

  it('has diminishing returns to population, so adding agents to a small panel helps most', () => {
    // Equal increments of 20 agents buy progressively less confidence.
    const first = signalConfidence(neutralSignal({ agentCount: 20 }));
    const second = signalConfidence(neutralSignal({ agentCount: 40 }));
    const third = signalConfidence(neutralSignal({ agentCount: 60 }));

    assert.ok(second - first > third - second);
    assert.ok(first > 0 && third < 1);
  });

  it('stays inside 0..1 for degenerate input', () => {
    const value = signalConfidence(neutralSignal({ agentCount: -5, rounds: -5, polarisation: 5 }));
    assert.ok(value >= 0 && value <= 1);
  });
});

describe('assessBehaviour', () => {
  it('changes nothing when the population behaves as already assumed', () => {
    const response = assessBehaviour(neutralSignal());
    assert.ok(Math.abs(response.realisation - NEUTRAL_REALISATION) < 1e-9);
    assert.ok(Math.abs(response.effectiveRealisation - NEUTRAL_REALISATION) < 1e-9);
  });

  it('does not double-count adoption already priced into the twin', () => {
    // A 50% adoption rate is the reference. Naively multiplying the lever by
    // adoption would halve every intervention; the delta model must not.
    const response = assessBehaviour(neutralSignal({ adoptionIntentShare: 0.5 }));
    assert.ok(response.effectiveRealisation > 0.99);
  });

  it('raises realisation when adoption beats the assumed rate', () => {
    const response = assessBehaviour(neutralSignal({ adoptionIntentShare: 0.9, oppositionShare: 0.1, supportShare: 0.9 }));
    assert.ok(response.realisation > 1);
    assert.ok(response.drivers.some(driver => /exceeds/.test(driver)));
  });

  it('lowers realisation when adoption falls short', () => {
    const response = assessBehaviour(neutralSignal({ adoptionIntentShare: 0.1, supportShare: 0.5, oppositionShare: 0.5 }));
    assert.ok(response.realisation < 1);
    assert.ok(response.drivers.some(driver => /falls short/.test(driver)));
  });

  it('drags on net opposition but not on mere noise', () => {
    // Loud but balanced: lots of opposition, matched by support. Not obstructive.
    const noisy = assessBehaviour(neutralSignal({ supportShare: 0.8, oppositionShare: 0.8 }));
    // Genuinely opposed: opposition exceeds support.
    const opposed = assessBehaviour(neutralSignal({ supportShare: 0.2, oppositionShare: 0.8 }));
    assert.ok(opposed.realisation < noisy.realisation);
    assert.ok(Math.abs(noisy.realisation - 1) < 1e-9, 'balanced argument alone should not move the plan');
  });

  it('discounts the whole signal when the population barely engaged', () => {
    const engaged = assessBehaviour(neutralSignal({ adoptionIntentShare: 0.1, salience: 1 }));
    const ignored = assessBehaviour(neutralSignal({ adoptionIntentShare: 0.1, salience: 0.05 }));
    assert.ok(ignored.realisation > engaged.realisation, 'low salience should pull back toward neutral');
    assert.ok(ignored.drivers.some(driver => /Low salience/.test(driver)));
  });

  it('never lets a signal zero out or double a plan', () => {
    const worst = assessBehaviour(neutralSignal({ adoptionIntentShare: 0, supportShare: 0, oppositionShare: 1 }));
    const best = assessBehaviour(neutralSignal({ adoptionIntentShare: 1, supportShare: 1, oppositionShare: 0 }));
    assert.ok(worst.realisation >= 0.3);
    assert.ok(best.realisation <= 1.3);
  });

  it('damps an uncertain signal toward no adjustment', () => {
    const confident = assessBehaviour(neutralSignal({ adoptionIntentShare: 0.1 }));
    const unsure = assessBehaviour(neutralSignal({ adoptionIntentShare: 0.1, agentCount: 10, rounds: 4 }));

    assert.ok(Math.abs(unsure.effectiveRealisation - 1) < Math.abs(confident.effectiveRealisation - 1));
    assert.ok(unsure.drivers.some(driver => /Confidence/.test(driver)));
  });

  it('always explains itself', () => {
    for (const signal of [neutralSignal(), neutralSignal({ adoptionIntentShare: 0.9 })]) {
      assert.ok(assessBehaviour(signal).drivers.length > 0);
    }
  });

  it('carries the signal and its provenance through', () => {
    const response = assessBehaviour(neutralSignal({ simulationId: 'sim_123' }));
    assert.equal(response.signal.provenance, 'simulated');
    assert.equal(response.signal.simulationId, 'sim_123');
    assert.equal(response.nodeId, 'agroprocessing.capacity');
  });
});

describe('resistanceRisk', () => {
  it('is zero without opposition', () => {
    assert.equal(resistanceRisk(neutralSignal({ oppositionShare: 0 })), 0);
  });

  it('rises with opposition, engagement and polarisation', () => {
    const quiet = resistanceRisk(neutralSignal({ oppositionShare: 0.8, salience: 0.1, polarisation: 0 }));
    const loud = resistanceRisk(neutralSignal({ oppositionShare: 0.8, salience: 1, polarisation: 1 }));
    assert.ok(loud > quiet, 'organised, engaged opposition should outrank quiet disapproval');
  });

  it('stays inside 0..1', () => {
    const value = resistanceRisk(neutralSignal({ oppositionShare: 5, salience: 5, polarisation: 5 }));
    assert.ok(value >= 0 && value <= 1);
  });
});

describe('modulateLevers', () => {
  const levers: SimulationLever[] = [
    { nodeId: 'agroprocessing.capacity', change: 0.2, label: 'Cold chain' },
    { nodeId: 'energy.generation', change: 0.5, label: 'New generation' },
  ];

  it('leaves a lever untouched when nothing was rehearsed for it', () => {
    assert.deepEqual(modulateLevers(levers, []), levers);
  });

  it('never reads a missing rehearsal as a negative one', () => {
    const response = assessBehaviour(neutralSignal({ adoptionIntentShare: 0.1 }));
    const modulated = modulateLevers(levers, [response]);

    const untouched = modulated.find(lever => lever.nodeId === 'energy.generation');
    assert.equal(untouched?.change, 0.5, 'unrehearsed levers must pass through unchanged');
  });

  it('scales a rehearsed lever by its effective realisation', () => {
    const response = assessBehaviour(neutralSignal({ adoptionIntentShare: 0.1 }));
    const modulated = modulateLevers(levers, [response]);

    const scaled = modulated.find(lever => lever.nodeId === 'agroprocessing.capacity');
    assert.ok(Math.abs((scaled?.change ?? 0) - 0.2 * response.effectiveRealisation) < 1e-12);
    assert.match(scaled?.label ?? '', /behavioural/);
  });

  it('preserves lever direction', () => {
    const response = assessBehaviour(neutralSignal({ adoptionIntentShare: 0.1 }));
    const negative = modulateLevers([{ nodeId: 'agroprocessing.capacity', change: -0.2 }], [response]);
    assert.ok((negative[0]?.change ?? 0) < 0);
  });
});

describe('summariseBehaviour', () => {
  const levers: SimulationLever[] = [
    { nodeId: 'agroprocessing.capacity', change: 0.2 },
    { nodeId: 'energy.generation', change: 0.5 },
  ];

  it('reports a neutral, zero-confidence position when nothing was rehearsed', () => {
    const summary = summariseBehaviour(levers, []);
    assert.equal(summary.meanRealisation, NEUTRAL_REALISATION);
    assert.equal(summary.meanConfidence, 0);
    assert.equal(summary.rehearsedCount, 0);
    assert.equal(summary.plannedCount, 2);
    assert.equal(summary.weakestLink, null);
  });

  it('counts only the rehearsals that match a planned lever', () => {
    const unrelated = assessBehaviour(neutralSignal({ nodeId: 'tourism.output' }));
    const summary = summariseBehaviour(levers, [unrelated]);
    assert.equal(summary.rehearsedCount, 0);
  });

  it('picks the weakest link by non-adoption rather than by loudest opposition', () => {
    // Quiet non-adoption kills more programmes than loud opposition does.
    const quietlyIgnored = assessBehaviour(
      neutralSignal({ nodeId: 'agroprocessing.capacity', adoptionIntentShare: 0.05, supportShare: 0.5, oppositionShare: 0.5 }),
    );
    const loudlyContested = assessBehaviour(
      neutralSignal({ nodeId: 'energy.generation', adoptionIntentShare: 0.6, supportShare: 0.5, oppositionShare: 0.7 }),
    );

    const summary = summariseBehaviour(levers, [quietlyIgnored, loudlyContested]);
    assert.equal(summary.weakestLink?.nodeId, 'agroprocessing.capacity');
    assert.equal(summary.rehearsedCount, 2);
    assert.ok(summary.peakResistanceRisk > 0);
  });
});
