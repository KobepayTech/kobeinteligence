/**
 * National level constants.
 *
 * The twin works in percentage changes; humans ask questions in megawatts,
 * jobs and shillings. These constants convert between the two, and let the
 * opportunity engine express an impact as "8,400 jobs" rather than "+0.21% of
 * formal employment".
 *
 * **Every value here is a seed estimate.** They are order-of-magnitude figures
 * carried so the engines produce interpretable output before official series
 * are connected. Replace them with NBS, BoT, TANESCO and TRA data before any
 * DiraOS figure is quoted outside the system.
 */

import type { Provenance } from '@/services/dira/types';

export interface NationalLevels {
  population: number;
  /** Working-age population participating in the labour force. */
  workforce: number;
  /** Share of the workforce in formal employment, 0..1. */
  formalEmploymentShare: number;
  /** Annual goods and services exports, USD. */
  exportsUsd: number;
  gdpUsd: number;
  /** Installed electricity generation capacity, MW. */
  generationCapacityMw: number;
  /** Annual electricity consumption per person, kWh. */
  electricityPerCapitaKwh: number;
  /** Annual tax revenue, TZS. */
  taxRevenueTzs: number;
  /** Indicative exchange rate, TZS per USD. */
  tzsPerUsd: number;
  provenance: Provenance;
}

export const NATIONAL_LEVELS: NationalLevels = {
  population: 68_000_000,
  workforce: 26_000_000,
  formalEmploymentShare: 0.15,
  exportsUsd: 14_000_000_000,
  gdpUsd: 85_000_000_000,
  generationCapacityMw: 3_800,
  electricityPerCapitaKwh: 130,
  taxRevenueTzs: 30_000_000_000_000,
  tzsPerUsd: 2_600,
  provenance: 'seed-estimate',
};

/** Number of people currently in formal employment. */
export function formalJobsCount(levels: NationalLevels = NATIONAL_LEVELS): number {
  return levels.workforce * levels.formalEmploymentShare;
}

/** Convert USD to TZS at the indicative rate. */
export function usdToTzs(usd: number, levels: NationalLevels = NATIONAL_LEVELS): number {
  return usd * levels.tzsPerUsd;
}

/** Convert TZS to USD at the indicative rate. */
export function tzsToUsd(tzs: number, levels: NationalLevels = NATIONAL_LEVELS): number {
  return tzs / levels.tzsPerUsd;
}
