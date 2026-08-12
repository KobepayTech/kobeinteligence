/**
 * DiraOS SIMULATE engine — scenario propagation over the national digital twin.
 *
 * Everything DiraOS can be asked to imagine runs through here:
 *
 * - *"What if Tanzania adds 5,000 MW of generation by 2032?"* — a scenario
 * - *"What does this USD 6.2bn railway deliver?"* — a project
 * - *"What if corporate tax moves 3 points?"* — a policy
 * - *"Where should TZS 10 trillion go?"* — a budget search over many scenarios
 *
 * They differ only in which twin node is shocked and by how much. The engine
 * propagates the shock along the elasticity graph, respecting lags, and reports
 * the effect on every Dira 2050 target — including how the probability of
 * arriving by 2050 changes.
 *
 * ## What this is not
 *
 * This is a structural elasticity model, not an econometrically estimated CGE.
 * Its outputs are decision-support comparisons — "this beats that, by roughly
 * this much" — and are labelled `simulated` throughout. They are not forecasts
 * and must not be published as such.
 */

import { getOutgoingEdges, isTwinNode } from '@/config/dira/twin';
import { assessTarget, arrivalProbability, progressFraction, yearsBetween } from '@/services/dira/trajectory';
import type { DiraTarget, TargetStatus } from '@/services/dira/types';

/** Maximum number of edges a single causal path may traverse. */
const MAX_PATH_DEPTH = 6;
/** Contributions smaller than this are dropped as numerical noise. */
const MIN_MAGNITUDE = 1e-5;
/** Shortest lag treated as instantaneous when computing realisation. */
const MIN_LAG_YEARS = 0.5;

/** An intervention, expressed as a percentage shock to one twin node. */
export interface SimulationLever {
  nodeId: string;
  /** Fractional change injected at the node. 0.25 means +25%. */
  change: number;
  label?: string;
}

/** A causal path from a lever to an affected node, kept for explanation. */
export interface PropagationPath {
  /** Node ids from the shocked node to the affected node. */
  nodes: string[];
  /** Fractional change this path alone delivers to the final node. */
  magnitude: number;
}

export interface PropagationResult {
  /** Fractional change per node id. */
  effects: Record<string, number>;
  /** Strongest paths overall, for "why did this happen" explanations. */
  paths: PropagationPath[];
}

/**
 * Share of an edge's effect realised within the remaining horizon.
 *
 * An effect with a three-year lag assessed over a one-year horizon is only a
 * third delivered; the same effect over ten years is fully delivered.
 */
function lagRealisation(lagYears: number, yearsAvailable: number): number {
  if (yearsAvailable <= 0) return 0;
  const lag = Math.max(MIN_LAG_YEARS, lagYears);
  return Math.min(1, yearsAvailable / lag);
}

/**
 * Propagate levers through the twin.
 *
 * Walks every acyclic path from each shocked node, multiplying elasticities and
 * lag realisations along the way. Paths may not revisit a node, which both
 * guarantees termination on a graph with feedback loops (tax revenue funds
 * energy, which grows GDP, which raises tax revenue) and stops a single
 * mechanism being counted twice in one chain.
 */
export function propagate(levers: SimulationLever[], horizonYears: number): PropagationResult {
  const effects: Record<string, number> = {};
  const paths: PropagationPath[] = [];

  interface Frame {
    nodeId: string;
    magnitude: number;
    yearsLeft: number;
    trail: string[];
  }

  for (const lever of levers) {
    if (!isTwinNode(lever.nodeId)) continue;
    if (!Number.isFinite(lever.change) || lever.change === 0) continue;

    effects[lever.nodeId] = (effects[lever.nodeId] ?? 0) + lever.change;

    const stack: Frame[] = [
      { nodeId: lever.nodeId, magnitude: lever.change, yearsLeft: horizonYears, trail: [lever.nodeId] },
    ];

    while (stack.length > 0) {
      const frame = stack.pop();
      if (!frame) break;
      if (frame.trail.length > MAX_PATH_DEPTH) continue;

      for (const edge of getOutgoingEdges(frame.nodeId)) {
        if (frame.trail.includes(edge.to)) continue;

        const realisation = lagRealisation(edge.lagYears, frame.yearsLeft);
        if (realisation <= 0) continue;

        const magnitude = frame.magnitude * edge.elasticity * realisation;
        if (Math.abs(magnitude) < MIN_MAGNITUDE) continue;

        effects[edge.to] = (effects[edge.to] ?? 0) + magnitude;

        const trail = [...frame.trail, edge.to];
        paths.push({ nodes: trail, magnitude });

        stack.push({
          nodeId: edge.to,
          magnitude,
          yearsLeft: frame.yearsLeft - edge.lagYears,
          trail,
        });
      }
    }
  }

  paths.sort((a, b) => Math.abs(b.magnitude) - Math.abs(a.magnitude));
  return { effects, paths };
}

/** How a single target fares under a scenario, against the baseline path. */
export interface TargetImpact {
  targetId: string;
  label: string;
  unit: string;
  /** 2050 projection if nothing changes. */
  baselineProjection: number;
  /** 2050 projection under the scenario. */
  scenarioProjection: number;
  /** Fractional change applied to the projection. */
  effect: number;
  baselineProbability: number;
  scenarioProbability: number;
  /** Percentage-point change in probability of arriving by 2050. */
  probabilityDelta: number;
  baselineStatus: TargetStatus;
  /** Strongest causal paths that produced this impact. */
  explanation: PropagationPath[];
}

export interface ScenarioResult {
  name: string;
  levers: SimulationLever[];
  horizonYears: number;
  asOf: string;
  impacts: TargetImpact[];
  /**
   * Mean probability-point gain across all targets. The single number used to
   * rank scenarios and budget allocations against each other.
   */
  diraImpactScore: number;
  /** Node-level effects, for inspection and for chaining simulations. */
  effects: Record<string, number>;
}

/** Clamp a simulated value into the indicator's natural bounds. */
function clampToBounds(target: DiraTarget, value: number): number {
  let result = value;
  if (target.valueMin !== undefined) result = Math.max(target.valueMin, result);
  if (target.valueMax !== undefined) result = Math.min(target.valueMax, result);
  return result;
}

/**
 * Run a scenario and report its effect on every supplied target.
 *
 * The scenario is applied to each target's *projection*, not to its current
 * value: the question DiraOS asks is not "what does this do today" but "where
 * does this leave Tanzania in 2050".
 */
export function simulate(
  name: string,
  levers: SimulationLever[],
  targets: DiraTarget[],
  options: { horizonYears?: number; asOf?: string } = {},
): ScenarioResult {
  const asOf = options.asOf ?? new Date().toISOString();
  const horizonYears =
    options.horizonYears ??
    Math.max(0, yearsBetween(asOf, targets[0]?.targetDate ?? '2050-12-31'));

  const { effects, paths } = propagate(levers, horizonYears);

  const impacts: TargetImpact[] = targets.map(target => {
    const assessment = assessTarget(target, asOf);
    const totalHorizon = yearsBetween(target.baseline.asOf, target.targetDate);

    // A target's driver nodes are the twin nodes it is measured on. Where a
    // target has several, the mean effect is used rather than the sum: they
    // describe the same quantity, not additive components of it.
    const nodeEffects = target.driverNodes.map(nodeId => effects[nodeId] ?? 0);
    const effect =
      nodeEffects.length > 0 ? nodeEffects.reduce((sum, value) => sum + value, 0) / nodeEffects.length : 0;

    const baselineProjection = assessment.projectedValue;
    const scenarioProjection = clampToBounds(target, baselineProjection * (1 + effect));

    const scenarioProbability = arrivalProbability(
      progressFraction(target, scenarioProjection),
      assessment.yearsRemaining,
      totalHorizon,
    );

    const explanation = paths
      .filter(path => target.driverNodes.includes(path.nodes[path.nodes.length - 1] ?? ''))
      .slice(0, 5);

    return {
      targetId: target.id,
      label: target.label,
      unit: target.unit,
      baselineProjection,
      scenarioProjection,
      effect,
      baselineProbability: assessment.probability,
      scenarioProbability,
      probabilityDelta: (scenarioProbability - assessment.probability) * 100,
      baselineStatus: assessment.status,
      explanation,
    };
  });

  const diraImpactScore =
    impacts.length > 0 ? impacts.reduce((sum, impact) => sum + impact.probabilityDelta, 0) / impacts.length : 0;

  return { name, levers, horizonYears, asOf, impacts, diraImpactScore, effects };
}

/** Rank scenarios by their contribution to the Vision. */
export function compareScenarios(scenarios: ScenarioResult[]): ScenarioResult[] {
  return [...scenarios].sort((a, b) => b.diraImpactScore - a.diraImpactScore);
}

/**
 * Convert a physical intervention into a percentage shock on a twin node.
 *
 * Simulations are specified in engineering units — megawatts, tonnes,
 * kilometres — while the twin works in percentage changes. This turns one into
 * the other given the current national level of that quantity.
 */
export function leverFromPhysicalUnits(
  nodeId: string,
  addedUnits: number,
  currentNationalUnits: number,
  label?: string,
): SimulationLever {
  if (currentNationalUnits <= 0) {
    return { nodeId, change: 0, label };
  }
  return { nodeId, change: addedUnits / currentNationalUnits, label };
}
