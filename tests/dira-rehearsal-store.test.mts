import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearRehearsals,
  getRehearsal,
  getRehearsalResponses,
  isUsingSeedRehearsals,
  loadSeedRehearsals,
  setRehearsal,
} from '@/services/dira/rehearsal-store';
import { isTwinNode } from '@/config/dira/twin';
import type { BehaviouralSignal } from '@/types/dira-behaviour';

function realSignal(nodeId: string): BehaviouralSignal {
  return {
    nodeId,
    intervention: 'Measured rehearsal from a real run',
    agentCount: 200,
    rounds: 40,
    supportShare: 0.7,
    oppositionShare: 0.1,
    adoptionIntentShare: 0.8,
    salience: 0.6,
    polarisation: 0.2,
    provenance: 'simulated',
    simulationId: 'sim_real',
  };
}

describe('rehearsal store', () => {
  beforeEach(() => {
    clearRehearsals();
  });

  it('starts empty, so no plan is silently treated as rehearsed', () => {
    assert.equal(isUsingSeedRehearsals(), false);
    assert.deepEqual(getRehearsalResponses(), []);
  });

  it('records and returns a rehearsal', () => {
    setRehearsal(realSignal('energy.generation'));
    assert.equal(getRehearsal('energy.generation')?.simulationId, 'sim_real');
    assert.equal(getRehearsalResponses().length, 1);
  });

  it('flags placeholder rehearsals loudly', () => {
    loadSeedRehearsals();
    assert.equal(isUsingSeedRehearsals(), true);
    for (const response of getRehearsalResponses()) {
      assert.match(response.signal.intervention, /not agent-simulation output/);
    }
  });

  it('never overwrites a real rehearsal with a placeholder', () => {
    setRehearsal(realSignal('energy.generation'));
    loadSeedRehearsals();

    const stored = getRehearsal('energy.generation');
    assert.equal(stored?.simulationId, 'sim_real');
    assert.doesNotMatch(stored?.intervention ?? '', /not agent-simulation output/);
  });

  it('only seeds nodes the twin actually knows about', () => {
    loadSeedRehearsals();
    for (const response of getRehearsalResponses()) {
      assert.ok(isTwinNode(response.nodeId), `${response.nodeId} is not a twin node`);
    }
  });

  it('assesses every stored signal into a bounded response', () => {
    loadSeedRehearsals();
    const responses = getRehearsalResponses();
    assert.ok(responses.length > 0);

    for (const response of responses) {
      assert.ok(response.realisation >= 0.3 && response.realisation <= 1.3);
      assert.ok(response.confidence >= 0 && response.confidence <= 1);
      assert.ok(response.resistanceRisk >= 0 && response.resistanceRisk <= 1);
      assert.equal(response.signal.provenance, 'simulated');
    }
  });

  it('produces a spread of realisations rather than one uniform verdict', () => {
    // The seed set exists to show supply outrunning demand; if every node
    // returned the same coefficient the demo would teach nothing.
    loadSeedRehearsals();
    const realisations = getRehearsalResponses().map(response => response.effectiveRealisation);
    assert.ok(Math.max(...realisations) - Math.min(...realisations) > 0.1);
  });

  it('shows capacity people must change behaviour to use landing below plan', () => {
    loadSeedRehearsals();
    const responses = new Map(getRehearsalResponses().map(response => [response.nodeId, response]));

    const passive = responses.get('energy.generation');
    const behavioural = responses.get('agroprocessing.capacity');

    assert.ok(passive !== undefined && behavioural !== undefined);
    assert.ok(
      behavioural.effectiveRealisation < passive.effectiveRealisation,
      'cold chain requires farmers to change behaviour; electricity does not',
    );
    assert.ok(behavioural.effectiveRealisation < 1);
  });

  it('clears back to empty', () => {
    loadSeedRehearsals();
    clearRehearsals();
    assert.equal(isUsingSeedRehearsals(), false);
    assert.equal(getRehearsal('energy.generation'), undefined);
  });
});
