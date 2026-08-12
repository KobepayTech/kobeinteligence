/**
 * DiraOS TRACK engine — trajectory assessment.
 *
 * Answers the first three questions DiraOS exists to answer, for any Dira 2050
 * target:
 *
 *   1. Where are we now?
 *   2. Where should we be by now?
 *   3. Are we moving fast enough to reach 2050?
 *
 * The engine draws a *required path* from the baseline to the 2050 target,
 * compares the latest observation against it, and converts the difference into
 * a status, a required acceleration and a probability of arrival.
 */

import type { DiraTarget, Observation, Provenance, TargetStatus } from '@/services/dira/types';

/** Mean length of a Gregorian year in milliseconds. */
const MS_PER_YEAR = 365.2425 * 24 * 60 * 60 * 1000;

/**
 * One standard deviation of terminal outcome, expressed as a fraction of the
 * baseline-to-target distance, at a full 25-year horizon.
 *
 * Calibration note: 0.5 says that a target one full "gap" short of its
 * trajectory today is roughly a 1-sigma miss with 25 years left. Over long
 * horizons compound growth genuinely disperses this much — a 5.5% vs 6.5%
 * annual path diverges ~27% over 25 years. Tune against historical Vision 2025
 * outcomes when that evaluation is available.
 */
const TERMINAL_SIGMA_AT_FULL_HORIZON = 0.5;

/** Floor on sigma so probabilities near the deadline stay finite. */
const MIN_SIGMA = 0.02;

/**
 * Shortest observation window from which an annual pace may be inferred.
 *
 * Annualising a move measured over days produces nonsense: a 5% rise one day
 * after the baseline implies a CAGR of billions of percent, and any projection
 * built on it is worthless. Below this window DiraOS reports that pace is not
 * yet measurable and projects from the planned pace instead — using the level
 * evidence it genuinely has, and not inventing momentum it does not.
 */
const MIN_RATE_WINDOW_YEARS = 0.5;

/** Progress-ratio bands that separate on-track from at-risk from off-track. */
const ON_TRACK_RATIO = 0.95;
const AT_RISK_RATIO = 0.75;

/**
 * Deadband in progress percentage points. A target inside this band of its
 * required path is called on-track regardless of ratio, so that trivial
 * deviations in the Vision's early years are not reported as failures.
 */
const STATUS_DEADBAND_PP = 0.5;

/** Full assessment of a single target against its required path. */
export interface TrajectoryAssessment {
  targetId: string;
  /** Date the assessment was computed for. */
  asOf: string;
  /** Observation the assessment is based on, if any. */
  current: Observation | null;
  /** Where the target should stand today to be on the required path. */
  requiredNow: number;
  /** Signed distance from the required path, in the target's own unit. */
  gap: number;
  /** Share of the baseline-to-target distance already covered, 0..100. */
  progressPct: number;
  /** Share that should have been covered by now, 0..100. */
  expectedProgressPct: number;
  /** progressPct - expectedProgressPct. Negative means behind. */
  variancePct: number;
  status: TargetStatus;
  /**
   * Realised pace since baseline. A rate per year for compound targets
   * (0.07 = 7%/yr), units per year for linear ones.
   */
  achievedRate: number;
  /** Pace required from today to still arrive on time, same units. */
  requiredRateRemaining: number;
  /** Pace that would have sufficed from the baseline. */
  requiredRateOriginal: number;
  /** How much faster than today's pace is now needed. */
  accelerationNeeded: number;
  /** Where the target lands in 2050 if today's pace simply continues. */
  projectedValue: number;
  /** Signed distance between the projection and the target. */
  projectedShortfall: number;
  /** Probability of reaching the target by its deadline, 0..1. */
  probability: number;
  /** Years left until the deadline. */
  yearsRemaining: number;
  /**
   * False when the observation window since the baseline is too short to infer
   * an annual pace. `achievedRate` then holds the planned pace rather than a
   * realised one, and the UI should show it as unavailable.
   */
  paceMeasurable: boolean;
  /** Provenance of the observation driving this assessment. */
  provenance: Provenance;
}

/** Fractional years between two ISO dates. */
export function yearsBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / MS_PER_YEAR;
}

/**
 * True when a compound path is well defined. Compound interpolation needs
 * strictly positive endpoints; a target heading to zero (extreme poverty) or
 * starting at zero must use the linear path.
 */
function canUseCompound(target: DiraTarget): boolean {
  return target.growth === 'compound' && target.baseline.value > 0 && target.targetValue > 0;
}

/**
 * The value a target must hold on `date` to be exactly on its required path.
 *
 * Compound targets interpolate geometrically, linear targets arithmetically.
 * Dates before the baseline return the baseline; dates after the deadline
 * return the target value.
 */
export function requiredValueAt(target: DiraTarget, date: string): number {
  const horizon = yearsBetween(target.baseline.asOf, target.targetDate);
  if (horizon <= 0) return target.targetValue;

  const elapsed = yearsBetween(target.baseline.asOf, date);
  const fraction = Math.min(1, Math.max(0, elapsed / horizon));

  if (canUseCompound(target)) {
    return target.baseline.value * (target.targetValue / target.baseline.value) ** fraction;
  }
  return target.baseline.value + (target.targetValue - target.baseline.value) * fraction;
}

/**
 * Share of the baseline-to-target journey represented by `value`, as a
 * fraction. Works in both directions: a poverty rate falling from 26% toward 0%
 * scores the same way as GDP climbing toward $1T.
 */
export function progressFraction(target: DiraTarget, value: number): number {
  const distance = target.targetValue - target.baseline.value;
  if (distance === 0) return value === target.targetValue ? 1 : 0;
  return (value - target.baseline.value) / distance;
}

/**
 * Realised pace between the baseline and an observation.
 *
 * `measurable` is false when the window is too short to infer an annual rate;
 * callers should then fall back to the planned pace rather than trusting the
 * number.
 */
function computeAchievedRate(target: DiraTarget, current: Observation): { rate: number; measurable: boolean } {
  const elapsed = yearsBetween(target.baseline.asOf, current.asOf);
  if (elapsed < MIN_RATE_WINDOW_YEARS) return { rate: 0, measurable: false };

  if (canUseCompound(target) && current.value > 0) {
    return { rate: (current.value / target.baseline.value) ** (1 / elapsed) - 1, measurable: true };
  }
  return { rate: (current.value - target.baseline.value) / elapsed, measurable: true };
}

/** Pace needed from `from` to arrive at the target on time. */
function computeRequiredRate(target: DiraTarget, fromValue: number, yearsRemaining: number): number {
  if (yearsRemaining <= 0) return 0;

  if (canUseCompound(target) && fromValue > 0) {
    return (target.targetValue / fromValue) ** (1 / yearsRemaining) - 1;
  }
  return (target.targetValue - fromValue) / yearsRemaining;
}

/** Where the target lands if today's realised pace simply continues. */
function projectForward(target: DiraTarget, current: Observation, achievedRate: number, yearsRemaining: number): number {
  if (yearsRemaining <= 0) return current.value;

  if (canUseCompound(target) && current.value > 0) {
    // A collapse steeper than -100%/yr is not representable; clamp so the
    // projection stays a real number.
    return current.value * (1 + Math.max(-0.99, achievedRate)) ** yearsRemaining;
  }
  return current.value + achievedRate * yearsRemaining;
}

/**
 * Standard normal CDF via the Abramowitz & Stegun 7.1.26 error-function
 * approximation (absolute error < 1.5e-7).
 */
export function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;

  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);

  return 0.5 * (1 + sign * y);
}

/**
 * Probability that a target arrives on time.
 *
 * The projection is expressed as a fraction of the required journey, then read
 * off a normal distribution whose spread narrows as the deadline approaches:
 * early on, almost anything is still recoverable; by 2049, the projection is
 * close to destiny.
 */
export function arrivalProbability(projectedFraction: number, yearsRemaining: number, totalHorizonYears: number): number {
  if (yearsRemaining <= 0) return projectedFraction >= 1 ? 1 : 0;
  if (totalHorizonYears <= 0) return projectedFraction >= 1 ? 1 : 0;

  const horizonShare = Math.min(1, Math.max(0, yearsRemaining / totalHorizonYears));
  const sigma = Math.max(MIN_SIGMA, TERMINAL_SIGMA_AT_FULL_HORIZON * Math.sqrt(horizonShare));

  return normalCdf((projectedFraction - 1) / sigma);
}

/** Classify a target from its realised versus expected progress. */
function classify(progress: number, expected: number, achieved: boolean): TargetStatus {
  if (achieved) return 'achieved';

  const variancePp = (progress - expected) * 100;
  if (variancePp >= -STATUS_DEADBAND_PP) return 'on-track';

  // Before the required path has moved at all, any shortfall is noise.
  if (expected <= 1e-9) return 'on-track';

  const ratio = progress / expected;
  if (ratio >= ON_TRACK_RATIO) return 'on-track';
  if (ratio >= AT_RISK_RATIO) return 'at-risk';
  return 'off-track';
}

/**
 * Assess one target as of `asOf` (defaults to now).
 *
 * With no observation the engine still reports where the target *should* be,
 * and returns status `no-data` rather than guessing.
 */
export function assessTarget(target: DiraTarget, asOf: string = new Date().toISOString()): TrajectoryAssessment {
  const requiredNow = requiredValueAt(target, asOf);
  const expectedProgress = progressFraction(target, requiredNow);
  const yearsRemaining = Math.max(0, yearsBetween(asOf, target.targetDate));
  const totalHorizon = yearsBetween(target.baseline.asOf, target.targetDate);
  const current = target.latest ?? null;

  if (!current) {
    return {
      targetId: target.id,
      asOf,
      current: null,
      requiredNow,
      gap: 0,
      progressPct: 0,
      expectedProgressPct: expectedProgress * 100,
      variancePct: 0,
      status: 'no-data',
      achievedRate: 0,
      requiredRateRemaining: computeRequiredRate(target, target.baseline.value, yearsRemaining),
      requiredRateOriginal: computeRequiredRate(target, target.baseline.value, totalHorizon),
      accelerationNeeded: 0,
      projectedValue: target.baseline.value,
      projectedShortfall: target.targetValue - target.baseline.value,
      probability: 0,
      yearsRemaining,
      paceMeasurable: false,
      provenance: target.baseline.provenance,
    };
  }

  const progress = progressFraction(target, current.value);
  const requiredRateRemaining = computeRequiredRate(target, current.value, yearsRemaining);
  const requiredRateOriginal = computeRequiredRate(target, target.baseline.value, totalHorizon);

  // With too short a window to measure momentum, carry the observed level
  // forward at the planned pace: the level is real evidence, the pace is not.
  const measured = computeAchievedRate(target, current);
  const achievedRate = measured.measurable ? measured.rate : requiredRateOriginal;
  const projectedValue = projectForward(target, current, achievedRate, yearsRemaining);
  const projectedFraction = progressFraction(target, projectedValue);

  return {
    targetId: target.id,
    asOf,
    current,
    requiredNow,
    // Signed so that positive always means "ahead of the required path",
    // whichever direction the indicator travels.
    gap: (current.value - requiredNow) * (target.direction === 'decrease' ? -1 : 1),
    progressPct: progress * 100,
    expectedProgressPct: expectedProgress * 100,
    variancePct: (progress - expectedProgress) * 100,
    status: classify(progress, expectedProgress, progress >= 1),
    achievedRate,
    requiredRateRemaining,
    requiredRateOriginal,
    accelerationNeeded: requiredRateRemaining - achievedRate,
    projectedValue,
    projectedShortfall: target.targetValue - projectedValue,
    probability: arrivalProbability(projectedFraction, yearsRemaining, totalHorizon),
    yearsRemaining,
    paceMeasurable: measured.measurable,
    provenance: current.provenance,
  };
}

/** Overall Vision progress, aggregated across targets. */
export interface VisionProgress {
  asOf: string;
  /** Mean realised progress across assessable targets, 0..100. */
  overallProgressPct: number;
  /** Mean required progress across the same targets, 0..100. */
  expectedProgressPct: number;
  variancePct: number;
  status: TargetStatus;
  counts: Record<TargetStatus, number>;
  /** Share of contributing observations that are not official measurements. */
  modelledShare: number;
  assessments: TrajectoryAssessment[];
}

/**
 * Aggregate many targets into the single number the command centre leads with.
 *
 * Targets are weighted equally: Dira 2050 does not rank its targets, and
 * inventing weights would smuggle in a policy judgement the Vision has not
 * made. `no-data` targets are excluded from the averages but still counted.
 */
export function assessVision(targets: DiraTarget[], asOf: string = new Date().toISOString()): VisionProgress {
  const assessments = targets.map(target => assessTarget(target, asOf));
  const counts: Record<TargetStatus, number> = {
    'on-track': 0,
    'at-risk': 0,
    'off-track': 0,
    achieved: 0,
    'no-data': 0,
  };
  for (const assessment of assessments) counts[assessment.status] += 1;

  const scored = assessments.filter(assessment => assessment.status !== 'no-data');
  if (scored.length === 0) {
    return {
      asOf,
      overallProgressPct: 0,
      expectedProgressPct: 0,
      variancePct: 0,
      status: 'no-data',
      counts,
      modelledShare: 1,
      assessments,
    };
  }

  const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
  const overall = mean(scored.map(assessment => assessment.progressPct));
  const expected = mean(scored.map(assessment => assessment.expectedProgressPct));
  const modelled = scored.filter(
    assessment => assessment.provenance !== 'official' && assessment.provenance !== 'dira-2050',
  ).length;

  return {
    asOf,
    overallProgressPct: overall,
    expectedProgressPct: expected,
    variancePct: overall - expected,
    status: classify(overall / 100, expected / 100, overall >= 100),
    counts,
    modelledShare: modelled / scored.length,
    assessments,
  };
}
