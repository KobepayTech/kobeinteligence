/**
 * DiraOS behavioural layer — coupling agent simulation to the national twin.
 *
 * ## The problem this solves
 *
 * The DiraOS twin is a macro model. Its elasticities say what happens *if* an
 * intervention lands as planned: build agro-processing capacity, and output
 * rises; extend digital services, and governance efficiency improves.
 *
 * It has no representation of whether the intervention lands at all. Farmers
 * may not switch crops. Citizens may not use the digital channel. A tariff may
 * be economically sound and politically unsurvivable. Every one of those is a
 * behavioural question, and a top-down elasticity graph structurally cannot
 * answer it.
 *
 * MiroFish rehearses the intervention against a population of simulated agents
 * and reports how they responded. This module turns that response into a
 * **realisation coefficient** that modulates the planned lever.
 *
 * ## Why this is a delta model, not an absolute one
 *
 * The obvious coupling — multiply the lever by the adoption rate — is wrong.
 * The twin's elasticities are empirical priors that *already* embed a typical
 * adoption response; multiplying by adoption again counts it twice and makes
 * every intervention look weaker than the evidence says.
 *
 * So the model measures a **deviation from the adoption already assumed**.
 * A population adopting at the reference rate returns a realisation of exactly
 * 1.0 and changes nothing. Only unusual enthusiasm or unusual resistance moves
 * the plan.
 *
 * ## Calibration status
 *
 * The constants below are structural priors, like the twin's elasticities.
 * They set how strongly a behavioural signal is allowed to move a plan, and
 * they are deliberately conservative. Validating them requires comparing
 * rehearsed predictions against realised programme outcomes — which is a
 * multi-year exercise, and until it happens the behavioural layer should be
 * read as a risk flag rather than as a correction.
 */

import type { BehaviouralResponse, BehaviouralSignal } from '@/types/dira-behaviour';
import type { SimulationLever } from '@/services/dira/simulator';

/**
 * Adoption rate the twin's elasticities are taken to already assume. A
 * population adopting at exactly this rate produces no adjustment.
 */
const REFERENCE_ADOPTION = 0.5;

/**
 * How far a full swing in adoption (from nobody to everybody) may move the
 * realisation coefficient. 0.6 means an unusually enthusiastic population can
 * lift a plan's delivered effect by up to 60%, and an indifferent one can cut
 * it by the same — before salience and confidence damp it.
 */
const ADOPTION_SENSITIVITY = 0.6;

/** How much net opposition drags delivery, over and above low adoption. */
const OPPOSITION_DRAG = 0.4;

/** Bounds on the coefficient, so no signal can zero out or double a plan. */
const MIN_REALISATION = 0.3;
const MAX_REALISATION = 1.3;

/** Population size at which sample-size confidence saturates. */
const REFERENCE_AGENT_COUNT = 200;
/** Rounds at which convergence confidence saturates. */
const REFERENCE_ROUNDS = 40;
/** How much full polarisation erodes confidence. */
const POLARISATION_CONFIDENCE_PENALTY = 0.5;

/** Neutral response, used when no rehearsal exists for a node. */
export const NEUTRAL_REALISATION = 1;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Confidence in a behavioural signal.
 *
 * Three independent penalties: too few agents, too few rounds for opinion to
 * settle, and a population that never agreed in the first place.
 */
export function signalConfidence(signal: BehaviouralSignal): number {
  // Sample-size confidence grows with the square root of population, so
  // doubling a small panel helps far more than doubling a large one.
  const sample = clamp(Math.sqrt(Math.max(0, signal.agentCount) / REFERENCE_AGENT_COUNT), 0, 1);
  const convergence = clamp(Math.max(0, signal.rounds) / REFERENCE_ROUNDS, 0, 1);
  const agreement = 1 - POLARISATION_CONFIDENCE_PENALTY * clamp(signal.polarisation, 0, 1);

  return clamp(sample * convergence * agreement, 0, 1);
}

/**
 * Risk that opposition obstructs delivery.
 *
 * Opposition only matters to the extent the population is engaged — quiet
 * disapproval rarely stops a programme — and a polarised population is more
 * likely to produce organised resistance than a uniformly lukewarm one.
 */
export function resistanceRisk(signal: BehaviouralSignal): number {
  const opposition = clamp(signal.oppositionShare, 0, 1);
  const engagement = 0.5 + 0.5 * clamp(signal.salience, 0, 1);
  const organisation = 0.5 + 0.5 * clamp(signal.polarisation, 0, 1);

  return clamp(opposition * engagement * organisation, 0, 1);
}

/**
 * Turn a simulated population's response into a realisation coefficient.
 *
 * Reading the result: 1.0 means "behaves as already assumed, change nothing".
 * 0.7 means "expect 30% less of this intervention to materialise than the twin
 * projects". The simulator applies {@link BehaviouralResponse.effectiveRealisation},
 * which is this value damped toward 1.0 by confidence.
 */
export function assessBehaviour(signal: BehaviouralSignal): BehaviouralResponse {
  const adoption = clamp(signal.adoptionIntentShare, 0, 1);
  const support = clamp(signal.supportShare, 0, 1);
  const opposition = clamp(signal.oppositionShare, 0, 1);
  const salience = clamp(signal.salience, 0, 1);

  // Deviation from the adoption the twin already assumes, mapped to -1..1 so
  // ADOPTION_SENSITIVITY reads as "effect of a full swing".
  const adoptionDelta = ((adoption - REFERENCE_ADOPTION) / REFERENCE_ADOPTION) * ADOPTION_SENSITIVITY;

  // Only *net* opposition drags. A population that argues loudly but supports
  // on balance is noisy, not obstructive.
  const netOpposition = Math.max(0, opposition - support);
  const frictionDelta = -OPPOSITION_DRAG * netOpposition;

  // Salience gates the whole signal: a population that barely engaged has not
  // told us much, so their response should barely move the plan.
  const adjustment = salience * (adoptionDelta + frictionDelta);
  const realisation = clamp(1 + adjustment, MIN_REALISATION, MAX_REALISATION);

  const confidence = signalConfidence(signal);
  const effectiveRealisation = 1 + confidence * (realisation - 1);

  const drivers: string[] = [];
  if (adoption > REFERENCE_ADOPTION + 0.05) {
    drivers.push(`Adoption intent ${(adoption * 100).toFixed(0)}% exceeds the ${(REFERENCE_ADOPTION * 100).toFixed(0)}% already assumed`);
  } else if (adoption < REFERENCE_ADOPTION - 0.05) {
    drivers.push(`Adoption intent ${(adoption * 100).toFixed(0)}% falls short of the ${(REFERENCE_ADOPTION * 100).toFixed(0)}% already assumed`);
  }
  if (netOpposition > 0.02) {
    drivers.push(`Net opposition ${(netOpposition * 100).toFixed(0)}% adds delivery friction`);
  }
  if (salience < 0.2) {
    drivers.push(`Low salience ${(salience * 100).toFixed(0)}% — the population barely engaged, so this signal is discounted`);
  }
  if (signal.polarisation > 0.6) {
    drivers.push(`Polarisation ${(signal.polarisation * 100).toFixed(0)}% — opinion split rather than settled`);
  }
  if (confidence < 0.3) {
    drivers.push(`Confidence ${(confidence * 100).toFixed(0)}% — too small or too short a rehearsal to move the plan much`);
  }
  if (drivers.length === 0) {
    drivers.push('Population behaves close to the response already assumed by the twin');
  }

  return {
    nodeId: signal.nodeId,
    realisation,
    effectiveRealisation,
    confidence,
    resistanceRisk: resistanceRisk(signal),
    drivers,
    signal,
  };
}

/**
 * Apply behavioural responses to a set of planned levers.
 *
 * A lever with no rehearsal passes through untouched — the absence of a
 * behavioural signal must never be read as a negative one.
 */
export function modulateLevers(
  levers: SimulationLever[],
  responses: BehaviouralResponse[],
): SimulationLever[] {
  const byNode = new Map(responses.map(response => [response.nodeId, response]));

  return levers.map(lever => {
    const response = byNode.get(lever.nodeId);
    if (!response) return lever;

    return {
      ...lever,
      change: lever.change * response.effectiveRealisation,
      label: lever.label
        ? `${lever.label} (×${response.effectiveRealisation.toFixed(2)} behavioural)`
        : lever.label,
    };
  });
}

/** Aggregate view of a plan's behavioural exposure. */
export interface BehaviouralSummary {
  /** Mean effective realisation across rehearsed levers. */
  meanRealisation: number;
  /** Mean confidence across rehearsed levers. */
  meanConfidence: number;
  /** Highest resistance risk on any rehearsed lever. */
  peakResistanceRisk: number;
  /** Levers that were rehearsed, of those planned. */
  rehearsedCount: number;
  plannedCount: number;
  /** The response most likely to derail the plan. */
  weakestLink: BehaviouralResponse | null;
}

/**
 * Summarise the behavioural exposure of a plan.
 *
 * `weakestLink` is chosen by lowest realisation rather than highest resistance:
 * quiet non-adoption kills more programmes than loud opposition does.
 */
export function summariseBehaviour(
  levers: SimulationLever[],
  responses: BehaviouralResponse[],
): BehaviouralSummary {
  const nodeIds = new Set(levers.map(lever => lever.nodeId));
  const relevant = responses.filter(response => nodeIds.has(response.nodeId));

  if (relevant.length === 0) {
    return {
      meanRealisation: NEUTRAL_REALISATION,
      meanConfidence: 0,
      peakResistanceRisk: 0,
      rehearsedCount: 0,
      plannedCount: levers.length,
      weakestLink: null,
    };
  }

  const mean = (pick: (response: BehaviouralResponse) => number): number =>
    relevant.reduce((sum, response) => sum + pick(response), 0) / relevant.length;

  return {
    meanRealisation: mean(response => response.effectiveRealisation),
    meanConfidence: mean(response => response.confidence),
    peakResistanceRisk: Math.max(...relevant.map(response => response.resistanceRisk)),
    rehearsedCount: relevant.length,
    plannedCount: levers.length,
    weakestLink: relevant.reduce((weakest, response) =>
      response.effectiveRealisation < weakest.effectiveRealisation ? response : weakest,
    ),
  };
}
