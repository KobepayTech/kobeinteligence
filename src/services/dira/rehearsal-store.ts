/**
 * Store of behavioural rehearsal results.
 *
 * Rehearsals are slow and expensive — every agent turn in MiroFish is an LLM
 * call — so they are not run on a dashboard refresh. They are launched from an
 * operator workflow, and the results are held here for the panels and the
 * rehearsal engine to read.
 *
 * Mirrors `store.ts`: starts empty, records real signals through
 * {@link setRehearsal}, and offers clearly-labelled placeholders so the
 * behavioural layer is demonstrable before the service is wired up.
 */

import { assessBehaviour } from '@/services/dira/behaviour';
import type { BehaviouralResponse, BehaviouralSignal } from '@/types/dira-behaviour';

const signals = new Map<string, BehaviouralSignal>();
let seeded = false;

/** Record a rehearsal result for a twin node. */
export function setRehearsal(signal: BehaviouralSignal): void {
  signals.set(signal.nodeId, signal);
  if (!isSeedSignal(signal)) seeded = false;
}

/** The stored signal for a node, if any. */
export function getRehearsal(nodeId: string): BehaviouralSignal | undefined {
  return signals.get(nodeId);
}

/** Drop every stored rehearsal. */
export function clearRehearsals(): void {
  signals.clear();
  seeded = false;
}

/** Assessed responses for every stored rehearsal. */
export function getRehearsalResponses(): BehaviouralResponse[] {
  return [...signals.values()].map(signal => assessBehaviour(signal));
}

const SEED_MARKER = 'DiraOS illustrative rehearsal — not agent-simulation output';

function isSeedSignal(signal: BehaviouralSignal): boolean {
  return signal.intervention.includes(SEED_MARKER);
}

/** True when any stored rehearsal is a placeholder rather than a real run. */
export function isUsingSeedRehearsals(): boolean {
  return seeded || [...signals.values()].some(isSeedSignal);
}

/**
 * Illustrative rehearsals, for demonstration before MiroFish is running.
 *
 * Chosen to show the pattern the behavioural layer exists to surface: supply
 * that outruns demand. Cold chain and digital government both score well on the
 * macro twin, but a population that does not use them delivers far less than
 * the plan assumes — while generation capacity, which people consume without
 * having to change any behaviour, lands close to plan.
 */
const SEED_REHEARSALS: Array<Omit<BehaviouralSignal, 'provenance' | 'intervention'> & { note: string }> = [
  {
    nodeId: 'energy.generation',
    note: 'Electricity is consumed without any behaviour change, so uptake tracks supply',
    agentCount: 180,
    rounds: 36,
    supportShare: 0.78,
    oppositionShare: 0.09,
    adoptionIntentShare: 0.74,
    salience: 0.62,
    polarisation: 0.18,
  },
  {
    nodeId: 'agroprocessing.capacity',
    note: 'Processing capacity requires farmers to change how and when they sell',
    agentCount: 160,
    rounds: 32,
    supportShare: 0.61,
    oppositionShare: 0.14,
    adoptionIntentShare: 0.28,
    salience: 0.44,
    polarisation: 0.3,
  },
  {
    nodeId: 'agriculture.productivity',
    note: 'Input and irrigation programmes depend on trust in extension services',
    agentCount: 200,
    rounds: 40,
    supportShare: 0.66,
    oppositionShare: 0.19,
    adoptionIntentShare: 0.52,
    salience: 0.71,
    polarisation: 0.34,
  },
  {
    nodeId: 'digital.gov_services',
    note: 'Digital services compete with a familiar in-person channel',
    agentCount: 150,
    rounds: 30,
    supportShare: 0.55,
    oppositionShare: 0.27,
    adoptionIntentShare: 0.31,
    salience: 0.58,
    polarisation: 0.52,
  },
  {
    nodeId: 'digital.adoption',
    note: 'Connectivity uptake is led by younger cohorts and spreads unevenly',
    agentCount: 190,
    rounds: 38,
    supportShare: 0.72,
    oppositionShare: 0.11,
    adoptionIntentShare: 0.63,
    salience: 0.67,
    polarisation: 0.41,
  },
];

/** Attach the illustrative rehearsals. Never overwrites a real result. */
export function loadSeedRehearsals(): void {
  for (const entry of SEED_REHEARSALS) {
    if (signals.has(entry.nodeId)) continue;
    const { note, ...rest } = entry;
    signals.set(entry.nodeId, {
      ...rest,
      intervention: `${note} — ${SEED_MARKER}`,
      provenance: 'simulated',
    });
  }
  seeded = true;
}
