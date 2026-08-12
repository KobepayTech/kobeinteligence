/**
 * DiraOS SIMULATE engine — budget allocation.
 *
 * Given an amount of money and a set of channels it could go to, find the split
 * that moves Tanzania furthest toward Dira 2050.
 *
 * The search is greedy on marginal impact: the budget is cut into chunks, and
 * each chunk goes to whichever channel buys the most additional Vision progress
 * *given everything allocated so far*. Because every channel has diminishing
 * returns, a channel that wins the first chunk stops winning once it is
 * saturated, and the allocation spreads on its own — no portfolio constraints
 * need to be hand-tuned.
 *
 * Greedy is used deliberately over a global search: with concave returns per
 * channel and an additive objective it lands at or very near the optimum, it
 * runs fast enough for an interactive UI, and — unlike a black-box optimiser —
 * every chunk it places can be explained to a finance ministry.
 */

import { simulate, type ScenarioResult, type SimulationLever } from '@/services/dira/simulator';
import type { DiraTarget } from '@/services/dira/types';

/** Default concavity. 0.6 means doubling spend buys ~1.5x the effect. */
const DEFAULT_ALPHA = 0.6;
/** Default number of chunks the budget is cut into. */
const DEFAULT_CHUNKS = 20;

/** A place money can go, and what it buys in the twin. */
export interface BudgetChannel {
  id: string;
  label: string;
  /** Twin node this spending shocks. */
  nodeId: string;
  /** Fractional change in the node delivered by spending `referenceSpend`. */
  yieldAtReference: number;
  /** Spend level at which `yieldAtReference` applies, in the budget's currency. */
  referenceSpend: number;
  /** Diminishing-returns exponent in (0, 1]. Lower saturates faster. */
  alpha?: number;
  /**
   * Absorptive capacity: spending beyond this in the period buys nothing more.
   * Real ministries cannot spend arbitrary sums usefully in one cycle.
   */
  maxSpend?: number;
}

export interface BudgetAllocation {
  channelId: string;
  label: string;
  amount: number;
  /** Share of the total budget, 0..1. */
  share: number;
  /** Fractional shock this allocation delivers to its node. */
  shock: number;
}

export interface BudgetPlan {
  totalBudget: number;
  allocations: BudgetAllocation[];
  /** Mean probability-point gain across targets under this plan. */
  diraImpactScore: number;
  scenario: ScenarioResult;
}

export interface BudgetComparison {
  recommended: BudgetPlan;
  /** Equal split across all channels, as the naive comparison. */
  evenSplit: BudgetPlan;
  /** How much better the recommendation is, in impact-score points. */
  improvement: number;
}

/**
 * Effect delivered by spending `amount` on a channel.
 *
 * Concave in spend, and flat once absorptive capacity is reached.
 */
export function channelShock(channel: BudgetChannel, amount: number): number {
  if (amount <= 0 || channel.referenceSpend <= 0) return 0;

  const capped = channel.maxSpend !== undefined ? Math.min(amount, channel.maxSpend) : amount;
  const alpha = channel.alpha ?? DEFAULT_ALPHA;
  return channel.yieldAtReference * (capped / channel.referenceSpend) ** alpha;
}

/** Turn an allocation map into the levers the simulator understands. */
function toLevers(channels: BudgetChannel[], amounts: Map<string, number>): SimulationLever[] {
  return channels
    .map(channel => ({
      nodeId: channel.nodeId,
      change: channelShock(channel, amounts.get(channel.id) ?? 0),
      label: channel.label,
    }))
    .filter(lever => lever.change !== 0);
}

function buildPlan(
  name: string,
  channels: BudgetChannel[],
  amounts: Map<string, number>,
  totalBudget: number,
  targets: DiraTarget[],
  asOf?: string,
): BudgetPlan {
  const scenario = simulate(name, toLevers(channels, amounts), targets, asOf ? { asOf } : {});

  const allocations: BudgetAllocation[] = channels
    .map(channel => {
      const amount = amounts.get(channel.id) ?? 0;
      return {
        channelId: channel.id,
        label: channel.label,
        amount,
        share: totalBudget > 0 ? amount / totalBudget : 0,
        shock: channelShock(channel, amount),
      };
    })
    .filter(allocation => allocation.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  return { totalBudget, allocations, diraImpactScore: scenario.diraImpactScore, scenario };
}

/**
 * Find the allocation of `totalBudget` across `channels` that maximises
 * progress toward the supplied targets.
 *
 * Returns both the recommendation and an even split, because "better than
 * spreading it evenly" is the comparison a budget committee actually asks for.
 */
export function optimiseBudget(
  totalBudget: number,
  channels: BudgetChannel[],
  targets: DiraTarget[],
  options: { chunks?: number; asOf?: string } = {},
): BudgetComparison {
  const chunks = Math.max(1, options.chunks ?? DEFAULT_CHUNKS);
  const chunkSize = totalBudget / chunks;

  const amounts = new Map<string, number>(channels.map(channel => [channel.id, 0]));

  if (totalBudget > 0 && channels.length > 0) {
    let currentScore = simulate('empty', [], targets, options.asOf ? { asOf: options.asOf } : {}).diraImpactScore;

    for (let chunk = 0; chunk < chunks; chunk += 1) {
      let bestChannel: BudgetChannel | null = null;
      let bestScore = currentScore;

      for (const channel of channels) {
        const existing = amounts.get(channel.id) ?? 0;

        // Skip channels that can no longer absorb money — their marginal
        // return is exactly zero and testing them wastes a simulation.
        if (channel.maxSpend !== undefined && existing >= channel.maxSpend) continue;

        amounts.set(channel.id, existing + chunkSize);
        const score = simulate(
          'trial',
          toLevers(channels, amounts),
          targets,
          options.asOf ? { asOf: options.asOf } : {},
        ).diraImpactScore;
        amounts.set(channel.id, existing);

        if (score > bestScore) {
          bestScore = score;
          bestChannel = channel;
        }
      }

      // No channel improves things — stop rather than allocating money that
      // buys nothing. The unallocated remainder is reported by shares summing
      // to less than 1.
      if (!bestChannel) break;

      amounts.set(bestChannel.id, (amounts.get(bestChannel.id) ?? 0) + chunkSize);
      currentScore = bestScore;
    }
  }

  const evenAmounts = new Map<string, number>(
    channels.map(channel => [channel.id, channels.length > 0 ? totalBudget / channels.length : 0]),
  );

  const recommended = buildPlan('Recommended portfolio', channels, amounts, totalBudget, targets, options.asOf);
  const evenSplit = buildPlan('Even split', channels, evenAmounts, totalBudget, targets, options.asOf);

  return {
    recommended,
    evenSplit,
    improvement: recommended.diraImpactScore - evenSplit.diraImpactScore,
  };
}

/**
 * Default budget channels, one per Dira 2050 strategic driver plus the sectors
 * that carry the most people.
 *
 * `yieldAtReference` is expressed against a TZS 1 trillion reference spend.
 * These conversion rates are the weakest assumption in DiraOS — they say how
 * much physical capacity a shilling buys — and should be replaced with unit
 * costs from actual project appraisals.
 */
export const DEFAULT_BUDGET_CHANNELS: BudgetChannel[] = [
  {
    id: 'channel-energy',
    label: 'Energy generation and transmission',
    nodeId: 'energy.generation',
    yieldAtReference: 0.09,
    referenceSpend: 1_000_000_000_000,
    maxSpend: 6_000_000_000_000,
  },
  {
    id: 'channel-transport',
    label: 'Transport infrastructure',
    nodeId: 'transport.freight_capacity',
    yieldAtReference: 0.08,
    referenceSpend: 1_000_000_000_000,
    maxSpend: 6_000_000_000_000,
  },
  {
    id: 'channel-agriculture',
    label: 'Agricultural productivity and irrigation',
    nodeId: 'agriculture.productivity',
    yieldAtReference: 0.11,
    referenceSpend: 1_000_000_000_000,
    maxSpend: 4_000_000_000_000,
  },
  {
    id: 'channel-agroprocessing',
    label: 'Agro-processing and cold chain',
    nodeId: 'agroprocessing.capacity',
    yieldAtReference: 0.14,
    referenceSpend: 1_000_000_000_000,
    maxSpend: 3_000_000_000_000,
  },
  {
    id: 'channel-education',
    label: 'Tertiary and technical education',
    nodeId: 'education.tertiary_enrolment',
    yieldAtReference: 0.1,
    referenceSpend: 1_000_000_000_000,
    maxSpend: 4_000_000_000_000,
  },
  {
    id: 'channel-digital',
    label: 'Digital infrastructure and adoption',
    nodeId: 'digital.adoption',
    yieldAtReference: 0.12,
    referenceSpend: 1_000_000_000_000,
    maxSpend: 3_000_000_000_000,
  },
  {
    id: 'channel-digital-gov',
    label: 'Digital government services',
    nodeId: 'digital.gov_services',
    yieldAtReference: 0.15,
    referenceSpend: 1_000_000_000_000,
    maxSpend: 2_000_000_000_000,
  },
  {
    id: 'channel-health',
    label: 'Health service coverage',
    nodeId: 'health.services',
    yieldAtReference: 0.1,
    referenceSpend: 1_000_000_000_000,
    maxSpend: 4_000_000_000_000,
  },
  {
    id: 'channel-rnd',
    label: 'Research and development',
    nodeId: 'rnd.intensity',
    yieldAtReference: 0.2,
    referenceSpend: 1_000_000_000_000,
    maxSpend: 1_500_000_000_000,
  },
];
