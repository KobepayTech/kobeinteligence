/**
 * DiraOS copilot — natural-language questions against the Vision.
 *
 * "Why are we behind the formal employment target?" and "show me opportunities
 * under USD 50 million" should both be answerable without navigating a menu.
 *
 * This module is deliberately a **deterministic intent router**, not an LLM
 * call. Routing a question to the right engine and assembling a factual,
 * cited answer is something a rule set does reliably, cheaply, offline and —
 * critically for a government system — reproducibly: the same question returns
 * the same numbers every time, and nothing is ever invented.
 *
 * An LLM layer belongs *on top* of this: paraphrasing the question into these
 * intents, and rendering {@link CopilotAnswer} into fluent English or Kiswahili.
 * The numbers stay the engines' work.
 */

import { DIRA_REGIONS } from '@/config/dira/regions';
import { assessTarget, assessVision } from '@/services/dira/trajectory';
import { arrivalYearAtCurrentPace, detectRisks } from '@/services/dira/cycle';
import { detectOpportunities, type Opportunity } from '@/services/dira/opportunity';
import { getOutgoingEdges } from '@/config/dira/twin';
import type { DiraTarget } from '@/services/dira/types';

export type CopilotIntent =
  | 'target-diagnosis'
  | 'target-probability'
  | 'find-opportunities'
  | 'region-need'
  | 'vision-status'
  | 'risks'
  | 'unknown';

/** A structured, fully-sourced answer. Rendering is the caller's job. */
export interface CopilotAnswer {
  intent: CopilotIntent;
  /** One-line answer. */
  headline: string;
  /** Supporting points, strongest first. */
  details: string[];
  /** Recommended next actions, where the engines can suggest any. */
  recommendations: string[];
  /** Opportunities attached to the answer, if the intent produced any. */
  opportunities?: Opportunity[];
  /** Targets the answer refers to. */
  targetIds: string[];
  /**
   * True when any number in the answer rests on seed estimates or nowcasts
   * rather than official statistics. Callers must surface this.
   */
  usesModelledData: boolean;
}

/** Keyword sets that identify each intent. Order matters — first match wins. */
const INTENT_PATTERNS: Array<{ intent: CopilotIntent; patterns: RegExp[] }> = [
  { intent: 'target-diagnosis', patterns: [/\bwhy\b/i, /\bwhat.*(caus|driv|behind)/i] },
  { intent: 'target-probability', patterns: [/\bwill we\b/i, /\bprobability\b/i, /\bchance\b/i, /\breach\b.*\b2050\b/i] },
  { intent: 'region-need', patterns: [/\bwhich region/i, /\bwhere.*\bneed/i, /\bregions?\b.*\bmost\b/i] },
  { intent: 'find-opportunities', patterns: [/\bopportunit/i, /\binvest/i, /\bhighest.?potential\b/i] },
  { intent: 'risks', patterns: [/\brisks?\b/i, /\balerts?\b/i, /\bwhat.*going wrong\b/i] },
  { intent: 'vision-status', patterns: [/\bhow are we doing\b/i, /\boverall\b/i, /\bstatus\b/i, /\bprogress\b/i] },
];

/** Classify a question. */
export function classifyIntent(question: string): CopilotIntent {
  for (const { intent, patterns } of INTENT_PATTERNS) {
    if (patterns.some(pattern => pattern.test(question))) return intent;
  }
  return 'unknown';
}

/**
 * Find the target a question is about, by matching words in its label.
 *
 * Scores on how many label words appear rather than requiring an exact phrase,
 * so "formal employment" and "decent jobs in the formal sector" both land on
 * the same target.
 */
export function matchTarget(question: string, targets: DiraTarget[]): DiraTarget | undefined {
  const asked = question.toLowerCase();

  let best: DiraTarget | undefined;
  let bestScore = 0;

  for (const target of targets) {
    const words = target.label
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter(word => word.length > 3);
    if (words.length === 0) continue;

    const hits = words.filter(word => asked.includes(word)).length;
    const score = hits / words.length;
    if (hits > 0 && score > bestScore) {
      bestScore = score;
      best = target;
    }
  }

  return best;
}

/** Parse a money ceiling like "under $50 million" or "below 20m". */
export function parseInvestmentCeiling(question: string): number | undefined {
  const match = /(?:under|below|less than|up to)\s*\$?\s*([\d.,]+)\s*(bn|billion|m|million|k|thousand)?/i.exec(question);
  if (!match) return undefined;

  const amount = Number.parseFloat((match[1] ?? '').replace(/,/g, ''));
  if (!Number.isFinite(amount)) return undefined;

  const scale = (match[2] ?? '').toLowerCase();
  if (scale.startsWith('b')) return amount * 1_000_000_000;
  if (scale.startsWith('m')) return amount * 1_000_000;
  if (scale.startsWith('k') || scale.startsWith('t')) return amount * 1_000;
  return amount;
}

/** Extract a leading count, as in "the five highest-potential investments". */
function parseCount(question: string, fallback: number): number {
  const words: Record<string, number> = { three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10 };
  const numeric = /\b(\d{1,2})\b/.exec(question);
  if (numeric?.[1]) {
    const value = Number.parseInt(numeric[1], 10);
    if (value > 0 && value <= 50) return value;
  }
  for (const [word, value] of Object.entries(words)) {
    if (new RegExp(`\\b${word}\\b`, 'i').test(question)) return value;
  }
  return fallback;
}

/**
 * Explain why a target is where it is, by walking the twin backwards.
 *
 * The constraints reported are the nodes that feed this target and are
 * themselves widely bottlenecked across regions — which is what "why" means
 * operationally: not a correlation, but a named blockage someone can act on.
 */
function diagnose(target: DiraTarget): { constraints: string[]; recommendations: string[] } {
  const upstream = new Set<string>();
  for (const node of target.driverNodes) {
    for (const candidate of DIRA_REGIONS.flatMap(region => Object.keys(region.constraints))) {
      if (getOutgoingEdges(candidate).some(edge => edge.to === node)) upstream.add(candidate);
    }
  }

  const severities = [...upstream]
    .map(nodeId => {
      const regions = DIRA_REGIONS.filter(region => (region.constraints[nodeId] ?? 0) >= 0.6);
      const mean =
        DIRA_REGIONS.reduce((sum, region) => sum + (region.constraints[nodeId] ?? 0), 0) / DIRA_REGIONS.length;
      return { nodeId, mean, regionCount: regions.length };
    })
    .filter(entry => entry.mean > 0)
    .sort((a, b) => b.mean - a.mean)
    .slice(0, 3);

  return {
    constraints: severities.map(
      entry =>
        `${entry.nodeId} is constrained in ${entry.regionCount} regions (mean severity ${(entry.mean * 100).toFixed(0)}%)`,
    ),
    recommendations: severities.map(entry => `Relieve ${entry.nodeId} — it feeds ${target.driverNodes.join(', ')}`),
  };
}

/** Format a USD amount compactly. */
function usd(value: number): string {
  if (Math.abs(value) >= 1e9) return `$${(value / 1e9).toFixed(1)}bn`;
  if (Math.abs(value) >= 1e6) return `$${(value / 1e6).toFixed(0)}m`;
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

/**
 * Answer a question about Dira 2050.
 *
 * Always returns an answer: an unrecognised question falls back to overall
 * Vision status with a note, rather than an error the user cannot act on.
 */
export function ask(question: string, targets: DiraTarget[], asOf: string = new Date().toISOString()): CopilotAnswer {
  const intent = classifyIntent(question);
  const target = matchTarget(question, targets);

  switch (intent) {
    case 'target-diagnosis': {
      if (!target) break;
      const assessment = assessTarget(target, asOf);
      const { constraints, recommendations } = diagnose(target);
      const arrival = arrivalYearAtCurrentPace(target, assessment);

      return {
        intent,
        headline: `${target.label} is ${Math.abs(assessment.variancePct).toFixed(1)}pp ${
          assessment.variancePct < 0 ? 'below' : 'above'
        } the trajectory required for 2050.`,
        details: [
          `Current progress ${assessment.progressPct.toFixed(1)}% against ${assessment.expectedProgressPct.toFixed(1)}% required by now.`,
          arrival === null
            ? 'At the current pace this target is not reached at all.'
            : `At the current pace the target would be reached around ${arrival}.`,
          ...constraints,
        ],
        recommendations,
        targetIds: [target.id],
        usesModelledData: assessment.provenance !== 'official',
      };
    }

    case 'target-probability': {
      if (!target) break;
      const assessment = assessTarget(target, asOf);
      return {
        intent,
        headline: `${(assessment.probability * 100).toFixed(0)}% probability of reaching ${target.label} by 2050.`,
        details: [
          `Projected 2050 value ${assessment.projectedValue.toLocaleString('en-US', { maximumFractionDigits: 1 })} ${target.unit} against a target of ${target.targetValue.toLocaleString('en-US')} ${target.unit}.`,
          `Required pace from today is ${(assessment.requiredRateRemaining * 100).toFixed(2)}${
            target.growth === 'compound' ? '%/yr' : ` ${target.unit}/yr`
          }; the pace achieved so far is ${(assessment.achievedRate * 100).toFixed(2)}${
            target.growth === 'compound' ? '%/yr' : ` ${target.unit}/yr`
          }.`,
        ],
        recommendations:
          assessment.accelerationNeeded > 0
            ? [`Close an annual pace gap of ${(assessment.accelerationNeeded * 100).toFixed(2)} points.`]
            : ['Current pace is sufficient; protect it.'],
        targetIds: [target.id],
        usesModelledData: assessment.provenance !== 'official',
      };
    }

    case 'find-opportunities': {
      const opportunities = detectOpportunities(targets, {
        asOf,
        limit: parseCount(question, 5),
        maxInvestmentUsd: parseInvestmentCeiling(question),
      });
      return {
        intent,
        headline: `${opportunities.length} opportunities matched, led by ${opportunities[0]?.label ?? 'none'} in ${opportunities[0]?.regionName ?? '—'}.`,
        details: opportunities.map(
          opportunity =>
            `${opportunity.label} — ${opportunity.regionName}: score ${opportunity.score.toFixed(0)}/100, ${usd(opportunity.investmentUsd)} capital, ~${Math.round(opportunity.jobsCreated).toLocaleString('en-US')} formal jobs.`,
        ),
        recommendations: opportunities
          .slice(0, 3)
          .map(opportunity => `Appraise ${opportunity.label} in ${opportunity.regionName}.`),
        opportunities,
        targetIds: [...new Set(opportunities.flatMap(opportunity => opportunity.targetsAffected))],
        usesModelledData: true,
      };
    }

    case 'region-need': {
      const opportunities = detectOpportunities(targets, { asOf });
      const byRegion = new Map<string, { name: string; score: number; count: number }>();
      for (const opportunity of opportunities) {
        const entry = byRegion.get(opportunity.regionId) ?? { name: opportunity.regionName, score: 0, count: 0 };
        entry.score += opportunity.score;
        entry.count += 1;
        byRegion.set(opportunity.regionId, entry);
      }

      const ranked = [...byRegion.entries()]
        .map(([id, entry]) => ({ id, name: entry.name, mean: entry.score / entry.count }))
        .sort((a, b) => b.mean - a.mean)
        .slice(0, parseCount(question, 5));

      return {
        intent,
        headline: `${ranked[0]?.name ?? 'No region'} shows the strongest unmet need.`,
        details: ranked.map(entry => `${entry.name}: mean opportunity score ${entry.mean.toFixed(0)}/100.`),
        recommendations: ranked.slice(0, 3).map(entry => `Commission a regional appraisal for ${entry.name}.`),
        targetIds: [],
        usesModelledData: true,
      };
    }

    case 'risks': {
      const risks = detectRisks(targets, asOf);
      return {
        intent,
        headline: `${risks.length} targets are at risk of missing 2050.`,
        details: risks.map(risk => `[${risk.severity}] ${risk.summary}`),
        recommendations: risks
          .filter(risk => risk.severity === 'critical')
          .map(risk => `Escalate ${risk.label} — probability ${(risk.probability * 100).toFixed(0)}%.`),
        targetIds: risks.map(risk => risk.targetId),
        usesModelledData: true,
      };
    }

    default:
      break;
  }

  // Everything that could not be answered as asked lands here and is reported
  // as overall Vision status — labelled as such, with the reason stated, rather
  // than returned under an intent the answer does not actually satisfy.
  const vision = assessVision(targets, asOf);
  const fallbackNote =
    intent === 'unknown'
      ? 'The question was not recognised; overall Vision status is shown instead.'
      : intent === 'vision-status'
        ? undefined
        : 'No specific Dira 2050 target was identified in the question; overall Vision status is shown instead.';

  return {
    intent: 'vision-status',
    headline: `Vision progress ${vision.overallProgressPct.toFixed(1)}% against ${vision.expectedProgressPct.toFixed(1)}% expected — ${vision.status}.`,
    details: [
      `${vision.counts['on-track']} on track, ${vision.counts['at-risk']} at risk, ${vision.counts['off-track']} off track.`,
      `${(vision.modelledShare * 100).toFixed(0)}% of contributing observations are modelled rather than official.`,
      ...(fallbackNote ? [fallbackNote] : []),
    ],
    recommendations: [],
    targetIds: vision.assessments.map(assessment => assessment.targetId),
    usesModelledData: vision.modelledShare > 0,
  };
}
