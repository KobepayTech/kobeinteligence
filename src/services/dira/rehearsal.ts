/**
 * DiraOS rehearsal — running a scenario twice, once as planned and once as the
 * population is expected to actually respond.
 *
 * This is where the two halves of the system meet:
 *
 * - the **twin** (`simulator.ts`) says what an intervention does if it lands
 * - the **behavioural layer** (`behaviour.ts`, fed by MiroFish) says how much
 *   of it lands
 *
 * The gap between the two is the useful output. A plan whose planned and
 * adjusted results agree is behaviourally safe. A plan where they diverge is
 * one that looks good on paper and depends on adoption nobody has checked.
 *
 * Composed rather than folded into `simulate()` on purpose: the twin stays a
 * pure macro model with no knowledge of agents, and a deployment without
 * MiroFish keeps exactly the behaviour it had before.
 */

import { modulateLevers, summariseBehaviour, type BehaviouralSummary } from '@/services/dira/behaviour';
import { simulate, type ScenarioResult, type SimulationLever } from '@/services/dira/simulator';
import type { BehaviouralResponse } from '@/types/dira-behaviour';
import type { DiraTarget } from '@/types/dira';

/** How far apart the planned and adjusted plans must be to matter. */
const MATERIAL_GAP_POINTS = 0.5;

export interface RehearsedScenario {
  name: string;
  /** The scenario as designed, assuming it lands as modelled. */
  planned: ScenarioResult;
  /** The same scenario after behavioural modulation of its levers. */
  adjusted: ScenarioResult;
  /** Aggregate behavioural exposure of the plan. */
  behaviour: BehaviouralSummary;
  responses: BehaviouralResponse[];
  /**
   * Impact score lost to behaviour, in probability points. Positive means the
   * population is expected to deliver less than the plan assumes.
   */
  behaviouralGap: number;
  /** True when the gap is large enough to change a decision. */
  materiallyDifferent: boolean;
}

/**
 * Run a scenario as planned and as expected to be received.
 *
 * With no responses supplied the two results are identical by construction,
 * which is the correct behaviour for a deployment with no rehearsal data: the
 * absence of a behavioural signal is not evidence of a problem.
 */
export function rehearseScenario(
  name: string,
  levers: SimulationLever[],
  targets: DiraTarget[],
  responses: BehaviouralResponse[] = [],
  options: { horizonYears?: number; asOf?: string } = {},
): RehearsedScenario {
  const planned = simulate(name, levers, targets, options);
  const adjustedLevers = modulateLevers(levers, responses);
  const adjusted = simulate(`${name} (behaviourally adjusted)`, adjustedLevers, targets, options);

  const behaviouralGap = planned.diraImpactScore - adjusted.diraImpactScore;

  return {
    name,
    planned,
    adjusted,
    behaviour: summariseBehaviour(levers, responses),
    responses: responses.filter(response => levers.some(lever => lever.nodeId === response.nodeId)),
    behaviouralGap,
    materiallyDifferent: Math.abs(behaviouralGap) >= MATERIAL_GAP_POINTS,
  };
}

/**
 * Rank rehearsed scenarios by what they are actually expected to deliver.
 *
 * Ranking on the adjusted score rather than the planned one is the whole point
 * of the exercise: an intervention the population will not take up should not
 * outrank a smaller one they will.
 */
export function compareRehearsals(scenarios: RehearsedScenario[]): RehearsedScenario[] {
  return [...scenarios].sort((a, b) => b.adjusted.diraImpactScore - a.adjusted.diraImpactScore);
}

/**
 * Scenarios whose ranking changes once behaviour is taken into account.
 *
 * These are the ones worth a decision-maker's attention — the plans that look
 * best on the twin alone but are not what the population will actually deliver.
 */
export function rankingChanges(scenarios: RehearsedScenario[]): Array<{
  name: string;
  plannedRank: number;
  adjustedRank: number;
  movement: number;
}> {
  const byPlanned = [...scenarios].sort((a, b) => b.planned.diraImpactScore - a.planned.diraImpactScore);
  const byAdjusted = compareRehearsals(scenarios);

  return scenarios
    .map(scenario => {
      const plannedRank = byPlanned.findIndex(candidate => candidate.name === scenario.name) + 1;
      const adjustedRank = byAdjusted.findIndex(candidate => candidate.name === scenario.name) + 1;
      return { name: scenario.name, plannedRank, adjustedRank, movement: plannedRank - adjustedRank };
    })
    .filter(entry => entry.movement !== 0)
    .sort((a, b) => Math.abs(b.movement) - Math.abs(a.movement));
}
