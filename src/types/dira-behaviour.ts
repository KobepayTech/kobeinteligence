/**
 * Types for the DiraOS behavioural layer — the bridge between the macro
 * national twin and agent-based social simulation (MiroFish/OASIS).
 *
 * Lives in the types layer so `config` and `services` may both import it.
 */

import type { Provenance } from '@/types/dira';

/**
 * What a population of simulated agents did in response to a rehearsed
 * intervention, reduced to the handful of quantities that actually bear on
 * whether the intervention lands.
 *
 * This is the *only* thing the DiraOS side consumes from an agent simulation.
 * Keeping the surface this narrow means the coupling model can be reasoned
 * about and tested without a running simulator, and means a different
 * agent engine could be swapped in behind it.
 */
export interface BehaviouralSignal {
  /** Twin node the rehearsed intervention acts on. */
  nodeId: string;
  /** Free-text description of what was rehearsed, for the audit trail. */
  intervention: string;
  /** How many agents were in the simulated population. */
  agentCount: number;
  /** Simulation rounds completed. */
  rounds: number;
  /** Share of agents expressing support, 0..1. */
  supportShare: number;
  /** Share expressing opposition, 0..1. */
  oppositionShare: number;
  /**
   * Share stating an intention to adopt, use or participate, 0..1. The single
   * most load-bearing quantity: supply-side capacity only becomes economic
   * activity when someone uses it.
   */
  adoptionIntentShare: number;
  /**
   * How much of the simulated discussion the intervention occupied, 0..1.
   * Low salience means the population barely engaged, so their response
   * carries little information either way.
   */
  salience: number;
  /**
   * Spread of opinion, 0..1. High means the population split rather than
   * converged — which lowers confidence and raises delivery risk without
   * necessarily changing the mean.
   */
  polarisation: number;
  /** Always 'simulated'. Present so the value cannot escape its provenance. */
  provenance: Provenance;
  /** Upstream simulation id, for tracing back to the run. */
  simulationId?: string;
}

/**
 * The behavioural layer's verdict on one intervention: how much of the planned
 * effect is expected to actually materialise.
 */
export interface BehaviouralResponse {
  nodeId: string;
  /**
   * Multiplier applied to the planned lever. 1.0 means the population behaves
   * as the twin's priors already assume; below 1 means adoption drags; above 1
   * means enthusiasm exceeds the baked-in expectation.
   */
  realisation: number;
  /**
   * `realisation` after damping by {@link confidence}. This is what the
   * simulator actually applies — an uncertain signal must not swing a plan.
   */
  effectiveRealisation: number;
  /** How much weight the signal deserves, 0..1. */
  confidence: number;
  /** Probability that opposition materially obstructs delivery, 0..1. */
  resistanceRisk: number;
  /** Human-readable reasons, strongest first. */
  drivers: string[];
  /** The signal this verdict was derived from. */
  signal: BehaviouralSignal;
}
