/**
 * DiraOS monthly national performance cycle.
 *
 * Dira 2050 is implemented through a 25-year plan feeding five-year and annual
 * plans. DiraOS adds a faster operational layer beneath those planning cycles:
 * a monthly loop that collects, validates, nowcasts, recalculates, detects and
 * reports — so a drift away from the 2050 trajectory is visible in weeks rather
 * than at the next five-year review.
 *
 * The monthly cadence is a DiraOS design choice, not a requirement of the
 * Vision document.
 */

import { assessTarget, assessVision, type TrajectoryAssessment, type VisionProgress } from '@/services/dira/trajectory';
import { detectOpportunities, type Opportunity } from '@/services/dira/opportunity';
import type { DiraTarget } from '@/services/dira/types';

/** A stage of the monthly cycle, keyed to the day of month it runs on. */
export interface CycleStage {
  id: string;
  label: string;
  /** First day of month the stage runs. */
  startDay: number;
  /** Last day of month the stage runs. */
  endDay: number;
}

export const MONTHLY_CYCLE: CycleStage[] = [
  { id: 'collect', label: 'Data collection', startDay: 1, endDay: 5 },
  { id: 'validate', label: 'Validation', startDay: 5, endDay: 10 },
  { id: 'nowcast', label: 'AI nowcasting', startDay: 10, endDay: 10 },
  { id: 'recalculate', label: 'Target recalculation', startDay: 11, endDay: 11 },
  { id: 'opportunities', label: 'Opportunity detection', startDay: 12, endDay: 12 },
  { id: 'risks', label: 'Risk detection', startDay: 13, endDay: 13 },
  { id: 'simulate', label: 'Simulation runs', startDay: 14, endDay: 14 },
  { id: 'report', label: 'Monthly national Dira report', startDay: 15, endDay: 15 },
];

/** Which stage of the monthly cycle a date falls in. */
export function currentStage(date: Date = new Date()): CycleStage | undefined {
  const day = date.getUTCDate();
  return MONTHLY_CYCLE.find(stage => day >= stage.startDay && day <= stage.endDay);
}

export type RiskSeverity = 'critical' | 'high' | 'medium';

export interface DiraRisk {
  targetId: string;
  label: string;
  severity: RiskSeverity;
  /** What the engine detected. */
  summary: string;
  /** Probability of reaching the target, 0..1. */
  probability: number;
  /** Extra annual pace required beyond what is being achieved. */
  accelerationNeeded: number;
  /** Year the target arrives at the current pace, or null if never. */
  arrivalYearAtCurrentPace: number | null;
}

/**
 * Year a target reaches its value at today's realised pace.
 *
 * Returns null when the current pace never gets there — the honest answer when
 * an indicator is flat or moving the wrong way, and more informative than an
 * arbitrarily distant year.
 */
export function arrivalYearAtCurrentPace(target: DiraTarget, assessment: TrajectoryAssessment): number | null {
  const current = assessment.current;
  if (!current) return null;

  const remaining = target.targetValue - current.value;
  if (remaining === 0) return new Date(current.asOf).getUTCFullYear();

  const currentYear = new Date(current.asOf).getUTCFullYear();

  if (target.growth === 'compound' && current.value > 0 && target.targetValue > 0) {
    const rate = assessment.achievedRate;
    if (rate <= 0) return null;
    const years = Math.log(target.targetValue / current.value) / Math.log(1 + rate);
    if (!Number.isFinite(years) || years < 0) return null;
    return Math.round(currentYear + years);
  }

  const pace = assessment.achievedRate;
  // Pace must point toward the target, not away from it.
  if (pace === 0 || Math.sign(pace) !== Math.sign(remaining)) return null;

  const years = remaining / pace;
  if (!Number.isFinite(years) || years < 0) return null;
  return Math.round(currentYear + years);
}

/**
 * Detect the targets that need attention this month.
 *
 * Severity comes from the probability of arrival rather than from status alone:
 * a target can be technically "at risk" but still very likely to land, and a
 * target can be nominally on track while its momentum has already gone.
 */
export function detectRisks(targets: DiraTarget[], asOf: string = new Date().toISOString()): DiraRisk[] {
  const risks: DiraRisk[] = [];

  for (const target of targets) {
    const assessment = assessTarget(target, asOf);
    if (assessment.status === 'achieved' || assessment.status === 'no-data') continue;
    if (assessment.probability >= 0.6) continue;

    const severity: RiskSeverity =
      assessment.probability < 0.25 ? 'critical' : assessment.probability < 0.45 ? 'high' : 'medium';

    const arrival = arrivalYearAtCurrentPace(target, assessment);
    const arrivalText =
      arrival === null
        ? 'the current pace does not reach it at all'
        : `the current pace reaches it in ${arrival}`;

    risks.push({
      targetId: target.id,
      label: target.label,
      severity,
      summary: `${target.label} is ${Math.abs(assessment.variancePct).toFixed(1)}pp ${
        assessment.variancePct < 0 ? 'behind' : 'ahead of'
      } its required path; ${arrivalText}.`,
      probability: assessment.probability,
      accelerationNeeded: assessment.accelerationNeeded,
      arrivalYearAtCurrentPace: arrival,
    });
  }

  const order: Record<RiskSeverity, number> = { critical: 0, high: 1, medium: 2 };
  risks.sort((a, b) => order[a.severity] - order[b.severity] || a.probability - b.probability);
  return risks;
}

export type MovementDirection = 'improving' | 'unchanged' | 'deteriorating';

/** Change in a target between two monthly runs. */
export interface TargetMovement {
  targetId: string;
  direction: MovementDirection;
  /** Change in variance against the required path, percentage points. */
  varianceDeltaPp: number;
}

/**
 * Compare this month's assessments against last month's.
 *
 * "Unchanged" is a band, not exact equality: monthly noise in a nowcast should
 * not be reported to leadership as a target that improved.
 */
export function compareRuns(
  previous: TrajectoryAssessment[],
  current: TrajectoryAssessment[],
  deadbandPp = 0.1,
): TargetMovement[] {
  const previousById = new Map(previous.map(assessment => [assessment.targetId, assessment]));

  return current.map(assessment => {
    const before = previousById.get(assessment.targetId);
    if (!before) return { targetId: assessment.targetId, direction: 'unchanged', varianceDeltaPp: 0 };

    const delta = assessment.variancePct - before.variancePct;
    const direction: MovementDirection =
      Math.abs(delta) <= deadbandPp ? 'unchanged' : delta > 0 ? 'improving' : 'deteriorating';

    return { targetId: assessment.targetId, direction, varianceDeltaPp: delta };
  });
}

/** The monthly report leadership receives. */
export interface MonthlyReport {
  /** ISO month, e.g. '2028-07'. */
  period: string;
  asOf: string;
  vision: VisionProgress;
  /** Overall trajectory out of 100 — the headline number. */
  trajectoryScore: number;
  movements: { improving: number; unchanged: number; deteriorating: number };
  risks: DiraRisk[];
  opportunities: Opportunity[];
  /** Probability of the USD 1 trillion economy target, 0..1. */
  gdpTargetProbability: number;
  /** Projected 2050 GDP at the current pace, USD. */
  gdpProjection2050: number;
  /** Share of the report resting on modelled rather than official data. */
  modelledShare: number;
}

/**
 * Run the monthly cycle and produce the national report.
 *
 * `previousAssessments` may be omitted on the first run, in which case every
 * target is reported as unchanged rather than as improving from zero.
 */
export function runMonthlyCycle(
  targets: DiraTarget[],
  options: { asOf?: string; previousAssessments?: TrajectoryAssessment[] } = {},
): MonthlyReport {
  const asOf = options.asOf ?? new Date().toISOString();
  const vision = assessVision(targets, asOf);
  const movements = compareRuns(options.previousAssessments ?? [], vision.assessments);

  const counts = { improving: 0, unchanged: 0, deteriorating: 0 };
  for (const movement of movements) counts[movement.direction] += 1;

  const gdp = vision.assessments.find(assessment => assessment.targetId === 'gdp-total');

  // The headline score blends how far the Vision has come with how likely its
  // targets are to arrive: progress alone would flatter a plan that has stalled,
  // and probability alone would ignore ground already covered.
  const meanProbability =
    vision.assessments.length > 0
      ? vision.assessments.reduce((sum, assessment) => sum + assessment.probability, 0) / vision.assessments.length
      : 0;
  const onPathShare =
    vision.expectedProgressPct > 0 ? Math.min(1.5, vision.overallProgressPct / vision.expectedProgressPct) : 1;

  return {
    period: asOf.slice(0, 7),
    asOf,
    vision,
    trajectoryScore: Math.round(Math.max(0, Math.min(100, (onPathShare * 0.5 + meanProbability * 0.5) * 100))),
    movements: counts,
    risks: detectRisks(targets, asOf),
    opportunities: detectOpportunities(targets, { asOf, limit: 20 }),
    gdpTargetProbability: gdp?.probability ?? 0,
    gdpProjection2050: gdp?.projectedValue ?? 0,
    modelledShare: vision.modelledShare,
  };
}
