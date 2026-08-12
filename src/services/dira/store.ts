/**
 * DiraOS observation store.
 *
 * Holds the current reading for each Dira 2050 target and hands the engines a
 * target set with observations attached. Real deployments feed this from NBS,
 * BoT, TRA, TANESCO and TCRA releases plus the nowcast model.
 *
 * Until those feeds exist, {@link loadSeedObservations} attaches illustrative
 * values so the system is demonstrable end to end. Those values are labelled
 * `seed-estimate`, {@link isUsingSeedData} reports true, and every panel is
 * expected to show that prominently. The alternative — shipping invented
 * numbers that look official — is the one thing a national reporting system
 * must never do.
 */

import { DIRA_TARGETS } from '@/config/dira/vision';
import type { DiraTarget, Observation } from '@/types/dira';

const observations = new Map<string, Observation>();
let seeded = false;

/** Record the latest observation for a target. */
export function setObservation(targetId: string, observation: Observation): void {
  observations.set(targetId, observation);
  if (observation.provenance !== 'seed-estimate') seeded = false;
}

/** The stored observation for a target, if any. */
export function getObservation(targetId: string): Observation | undefined {
  return observations.get(targetId);
}

/** Drop every stored observation. */
export function clearObservations(): void {
  observations.clear();
  seeded = false;
}

/** True when any part of the current picture rests on seed placeholders. */
export function isUsingSeedData(): boolean {
  return seeded || [...observations.values()].some(entry => entry.provenance === 'seed-estimate');
}

/**
 * Illustrative current values, for demonstration before real feeds exist.
 *
 * The values describe a Tanzania a little into the Vision period that is ahead
 * on some targets and behind on others — the realistic case, and the one that
 * exercises every branch of the engines. They are not measurements.
 */
const SEED_OBSERVATIONS: Array<{ targetId: string; value: number; asOf: string }> = [
  { targetId: 'gdp-total', value: 104_000_000_000, asOf: '2029-12-31' },
  { targetId: 'gdp-per-capita', value: 1_480, asOf: '2029-12-31' },
  { targetId: 'extreme-poverty', value: 23.4, asOf: '2029-12-31' },
  { targetId: 'life-expectancy', value: 68.1, asOf: '2029-12-31' },
  { targetId: 'higher-education', value: 10.2, asOf: '2029-12-31' },
  { targetId: 'formal-employment', value: 17.1, asOf: '2029-12-31' },
  { targetId: 'electricity-per-capita', value: 186, asOf: '2029-12-31' },
  { targetId: 'ict-usage', value: 43.5, asOf: '2029-12-31' },
  { targetId: 'digital-government', value: 41.0, asOf: '2029-12-31' },
  { targetId: 'food-production', value: 122, asOf: '2029-12-31' },
];

/** Attach the illustrative seed observations. Overwrites nothing already set. */
export function loadSeedObservations(): void {
  for (const entry of SEED_OBSERVATIONS) {
    if (observations.has(entry.targetId)) continue;
    observations.set(entry.targetId, {
      value: entry.value,
      asOf: entry.asOf,
      provenance: 'seed-estimate',
      source: 'DiraOS seed data — not an official statistic',
    });
  }
  seeded = true;
}

/**
 * The Dira 2050 targets with their current observations attached.
 *
 * This is what every panel and engine call should read, rather than importing
 * {@link DIRA_TARGETS} directly — that constant carries the Vision's structure
 * but no live readings.
 */
export function getTargetsWithObservations(): DiraTarget[] {
  return DIRA_TARGETS.map(target => {
    const latest = observations.get(target.id);
    return latest ? { ...target, latest } : target;
  });
}
