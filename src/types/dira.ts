/**
 * DiraOS 2050 — core domain types.
 *
 * DiraOS turns the Tanzania National Development Vision 2050 (Dira ya Taifa ya
 * Maendeleo 2050) from a document into an execution system. Every quantity that
 * flows through the engines carries a {@link Provenance} tag so an official
 * statistic is never silently confused with a model estimate or a placeholder.
 */

/**
 * Where a number came from. This is deliberately part of the data model rather
 * than documentation: the UI renders official values and model estimates
 * differently, and the trajectory engine refuses to treat a seed placeholder as
 * a verified measurement.
 */
export type Provenance =
  /** Stated explicitly in the Dira 2050 document. Authoritative for targets. */
  | 'dira-2050'
  /** Published by an official statistical authority (NBS, BoT, MoFP, TRA...). */
  | 'official'
  /**
   * Placeholder carried so the engines can run end-to-end before real data
   * integration. Never present these as facts.
   */
  | 'seed-estimate'
  /** Produced by the DiraOS nowcast model from higher-frequency proxies. */
  | 'nowcast'
  /** Produced by the DiraOS simulation engine under stated assumptions. */
  | 'simulated';

/** Provenances that may be presented to a user as measured reality. */
export const MEASURED_PROVENANCES: readonly Provenance[] = ['dira-2050', 'official'];

/** A single measurement of an indicator at a point in time. */
export interface Observation {
  value: number;
  /** ISO-8601 date on which the measured period ends. */
  asOf: string;
  provenance: Provenance;
  /** Publishing body or model name. */
  source?: string;
  /** Model confidence in 0..1. Only meaningful for nowcast/simulated values. */
  confidence?: number;
}

/** Whether progress means the indicator going up or down. */
export type TargetDirection = 'increase' | 'decrease';

/**
 * Shape of the required path between baseline and target.
 *
 * `compound` suits quantities that grow multiplicatively (GDP, GDP per capita).
 * `linear` suits bounded percentages and rates (literacy, coverage, life
 * expectancy) where constant-rate growth is the honest default.
 */
export type GrowthModel = 'linear' | 'compound';

/** Execution status of a target against its required trajectory. */
export type TargetStatus = 'on-track' | 'at-risk' | 'off-track' | 'achieved' | 'no-data';

/**
 * A higher-frequency indicator used to nowcast a slow-moving official
 * statistic. Tanzania publishes GDP, poverty and life expectancy far less often
 * than tax receipts or electricity consumption, so DiraOS estimates the gap.
 */
export interface NowcastProxy {
  id: string;
  label: string;
  /**
   * Share of the nowcast this proxy carries, before freshness adjustment.
   * Weights across a target's proxies are normalised, so they need not sum to 1.
   */
  weight: number;
  /**
   * Elasticity of the target indicator with respect to this proxy: a 1% move in
   * the proxy implies an `elasticity`% move in the target.
   */
  elasticity: number;
  /** Typical publication lag in days, used to discount stale proxies. */
  publicationLagDays: number;
}

/** A machine-readable Dira 2050 target. */
export interface DiraTarget {
  id: string;
  /** Owning national goal. */
  goalId: string;
  label: string;
  /** Kiswahili label — Dira 2050 is published in both languages. */
  labelSw: string;
  /** Unit of the value, e.g. 'USD', 'years', '% of population'. */
  unit: string;
  direction: TargetDirection;
  growth: GrowthModel;
  /** Starting point the required trajectory is drawn from. */
  baseline: Observation;
  /** The 2050 destination, as stated in Dira 2050. */
  targetValue: number;
  /** ISO-8601 deadline, normally 2050-12-31. */
  targetDate: string;
  /**
   * Natural lower bound of the indicator, if it has one. A poverty rate cannot
   * fall below 0. Simulation results are clamped to these bounds so a large
   * shock cannot produce an impossible value.
   */
  valueMin?: number;
  /** Natural upper bound — a share of population cannot exceed 100. */
  valueMax?: number;
  /**
   * Indicator nodes in the national twin that move this target. Used by the
   * opportunity and simulation engines to trace cause.
   */
  driverNodes: string[];
  /** Proxies for nowcasting between official releases. */
  nowcastProxies: NowcastProxy[];
  /** Most recent observation, official or otherwise. */
  latest?: Observation;
  /** Where in Dira 2050 this target is stated. */
  citation: string;
}

/** One of Dira 2050's national goals. */
export interface DiraGoal {
  id: string;
  label: string;
  labelSw: string;
  /**
   * False when the exact official wording still needs checking against the
   * source PDF. DiraOS groups verified targets under working goal names rather
   * than inventing authoritative-sounding text.
   */
  officialWordingVerified: boolean;
}

/**
 * A strategic driver (accelerator) of national transformation. Dira 2050 names
 * five; DiraOS treats them as the levers most simulations pull.
 */
export interface StrategicDriver {
  id: string;
  label: string;
  labelSw: string;
  /** Twin node this driver injects shocks into. */
  primaryNode: string;
  citation: string;
}

/** A transformation sector assessed for its contribution to the Vision. */
export interface TransformationSector {
  id: string;
  label: string;
  labelSw: string;
  primaryNode: string;
  /**
   * Share of current GDP, used to weight sector shocks into aggregate GDP.
   * Seed estimates until national accounts are wired in.
   */
  gdpShare: number;
  gdpShareProvenance: Provenance;
  citation: string;
}

/** A Tanzanian region, for the opportunity map. */
export interface DiraRegion {
  id: string;
  name: string;
  zone: string;
  /**
   * Which union the region belongs to. Mainland and Zanzibar publish separate
   * statistics (NBS and OCGS), so aggregation has to know the difference.
   */
  jurisdiction: RegionJurisdiction;
  lat: number;
  lon: number;
  /** Sectors with an existing base in the region. */
  sectorStrengths: string[];
  /**
   * Structural constraints detected in the region, keyed by twin node id.
   * Value is severity in 0..1 — higher means a bigger bottleneck.
   */
  constraints: Record<string, number>;
  /** Population in millions. Seed estimates pending census integration. */
  populationM: number;
  populationProvenance: Provenance;
}

/** Which union a region belongs to. */
export type RegionJurisdiction = 'mainland' | 'zanzibar';

/**
 * A directed edge in the national digital twin: a change in `from` propagates
 * to `to`, scaled by `elasticity` and delayed by `lagYears`.
 */
export interface TwinEdge {
  from: string;
  to: string;
  /** A 1% change in `from` produces an `elasticity`% change in `to`. */
  elasticity: number;
  /** Years before the effect is substantially realised. */
  lagYears: number;
  /** Why this link exists — surfaced in explanations. */
  rationale: string;
}

/** A node in the national digital twin. */
export interface TwinNode {
  id: string;
  label: string;
  unit: string;
  /** Sector or driver this node belongs to, for grouping in the UI. */
  domain: string;
}
