/**
 * DiraOS THINK engine — turning development gaps into investment opportunities.
 *
 * A dashboard that colours a target red has told you almost nothing. The useful
 * step is the next one: this target is behind, *these* bottlenecks are why, and
 * closing them in *this* region is a specific, sized, investable proposition.
 *
 * ## Scoring
 *
 * Dira 2050 says priority transformation sectors should be assessed on their
 * ability to generate jobs, exports and GDP, their linkages with other sectors,
 * and their value addition. DiraOS scores opportunities on exactly those five
 * criteria rather than inventing its own, so a high-scoring opportunity is
 * high-scoring in the Vision's own terms.
 *
 * The first four are measured — not asserted — by running the intervention
 * through the national digital twin and reading the effect off the employment,
 * export and GDP nodes, with linkage breadth taken from how far the shock
 * travels. Only value addition is a property of the intervention type itself.
 */

import { NATIONAL_LEVELS, formalJobsCount, usdToTzs } from '@/config/dira/baseline-levels';
import { DIRA_REGIONS } from '@/config/dira/regions';
import { assessTarget } from '@/services/dira/trajectory';
import { propagate } from '@/services/dira/simulator';
import type { DiraRegion, DiraTarget } from '@/services/dira/types';

/** Horizon over which an opportunity's impact is assessed. */
const OPPORTUNITY_HORIZON_YEARS = 10;
/**
 * A node counts toward the *linkage breadth* score once the shock reaching it
 * exceeds this. Deliberately coarse: the linkage criterion asks how widely an
 * intervention matters, so trace effects should not inflate it.
 */
const LINKAGE_THRESHOLD = 0.001;

/**
 * A target counts as *affected* once the shock reaching one of its driver nodes
 * exceeds this. Deliberately fine: "does this intervention move the GDP target
 * at all" is a different question from "is GDP a major linkage", and a small
 * but real contribution still belongs in the attribution.
 */
const TARGET_EFFECT_THRESHOLD = 1e-6;

/**
 * Scaling constants that map a raw twin effect onto a 0..100 sub-score.
 *
 * A 1% national gain in the relevant aggregate scores 100 on that criterion.
 * These set the sensitivity of the scale, not the ranking: changing them moves
 * all opportunities together.
 */
const SCORE_SCALE = { jobs: 0.01, exports: 0.01, gdp: 0.01, linkages: 12 } as const;

/** Weights across Dira 2050's five sector-assessment criteria. */
const CRITERION_WEIGHTS = {
  jobs: 0.25,
  exports: 0.2,
  gdp: 0.25,
  linkages: 0.15,
  valueAddition: 0.15,
} as const;

/**
 * A class of intervention that relieves a specific bottleneck.
 *
 * `capexPerPercentUsd` is the capital needed to move the national level of that
 * node by one percent — the figure that turns a modelled shock into a headline
 * investment size. All are seed estimates pending real project unit costs.
 */
export interface InterventionTemplate {
  id: string;
  /** Twin node this intervention relieves. */
  nodeId: string;
  label: string;
  labelSw: string;
  /** Value-addition score in 0..100, a property of the intervention type. */
  valueAddition: number;
  capexPerPercentUsd: number;
  /** Sectors this intervention belongs to, for filtering. */
  sectorIds: string[];
}

export const INTERVENTION_TEMPLATES: InterventionTemplate[] = [
  {
    id: 'intervention-agroprocessing',
    nodeId: 'agroprocessing.capacity',
    label: 'Agro-processing and cold-chain capacity',
    labelSw: 'Uwezo wa kusindika mazao na kuhifadhi kwa baridi',
    valueAddition: 90,
    capexPerPercentUsd: 22_000_000,
    sectorIds: ['sector-agriculture', 'sector-manufacturing'],
  },
  {
    id: 'intervention-agri-productivity',
    nodeId: 'agriculture.productivity',
    label: 'Irrigation, inputs and extension services',
    labelSw: 'Umwagiliaji, pembejeo na huduma za ugani',
    valueAddition: 60,
    capexPerPercentUsd: 30_000_000,
    sectorIds: ['sector-agriculture'],
  },
  {
    id: 'intervention-freight',
    nodeId: 'transport.freight_capacity',
    label: 'Freight and logistics capacity',
    labelSw: 'Uwezo wa usafirishaji wa mizigo',
    valueAddition: 55,
    capexPerPercentUsd: 60_000_000,
    sectorIds: ['sector-services', 'sector-construction'],
  },
  {
    id: 'intervention-generation',
    nodeId: 'energy.generation',
    label: 'Generation capacity and grid extension',
    labelSw: 'Uwezo wa kuzalisha umeme na kupanua gridi',
    valueAddition: 70,
    capexPerPercentUsd: 55_000_000,
    sectorIds: ['sector-manufacturing', 'sector-services'],
  },
  {
    id: 'intervention-skills',
    nodeId: 'education.skills',
    label: 'Technical and vocational skills development',
    labelSw: 'Maendeleo ya ujuzi wa ufundi na amali',
    valueAddition: 65,
    capexPerPercentUsd: 18_000_000,
    sectorIds: ['sector-services'],
  },
  {
    id: 'intervention-water',
    nodeId: 'water.access',
    label: 'Water supply infrastructure',
    labelSw: 'Miundombinu ya majisafi',
    valueAddition: 40,
    capexPerPercentUsd: 25_000_000,
    sectorIds: ['sector-construction'],
  },
  {
    id: 'intervention-digital-gov',
    nodeId: 'digital.gov_services',
    label: 'Digital government service delivery',
    labelSw: 'Utoaji wa huduma za serikali kidijitali',
    valueAddition: 85,
    capexPerPercentUsd: 8_000_000,
    sectorIds: ['sector-services', 'sector-financial'],
  },
  {
    id: 'intervention-digital-adoption',
    nodeId: 'digital.adoption',
    label: 'Connectivity and digital adoption',
    labelSw: 'Muunganisho na matumizi ya kidijitali',
    valueAddition: 75,
    capexPerPercentUsd: 15_000_000,
    sectorIds: ['sector-services', 'sector-financial'],
  },
  {
    id: 'intervention-logistics-cost',
    nodeId: 'transport.logistics_cost',
    label: 'Logistics cost reduction (corridors and handling)',
    labelSw: 'Kupunguza gharama za usafirishaji',
    valueAddition: 50,
    capexPerPercentUsd: 40_000_000,
    sectorIds: ['sector-services'],
  },
];

/** The five Dira 2050 criteria, each scored 0..100. */
export interface OpportunityScores {
  jobs: number;
  exports: number;
  gdp: number;
  linkages: number;
  valueAddition: number;
}

export interface Opportunity {
  id: string;
  label: string;
  labelSw: string;
  regionId: string;
  regionName: string;
  interventionId: string;
  nodeId: string;
  sectorIds: string[];
  /** Why this was detected — the bottleneck and the targets it holds back. */
  reason: string;
  /** Severity of the local bottleneck, 0..1. */
  constraintSeverity: number;
  /** Fractional national shock this opportunity represents. */
  nationalShock: number;
  /** Indicative capital requirement, USD. */
  investmentUsd: number;
  /** Indicative capital requirement, TZS. */
  investmentTzs: number;
  /** Additional formal jobs implied by the modelled employment effect. */
  jobsCreated: number;
  /** Additional annual exports implied, USD. */
  exportImpactUsdPerYear: number;
  /** Additional GDP implied, USD. */
  gdpImpactUsd: number;
  /** Dira 2050 targets this opportunity moves. */
  targetsAffected: string[];
  scores: OpportunityScores;
  /** Weighted composite, 0..100. */
  score: number;
}

/** Map a raw effect onto 0..100 against its scale constant. */
function subScore(value: number, scale: number): number {
  return Math.max(0, Math.min(100, (value / scale) * 100));
}

/**
 * Urgency multiplier from how badly the affected targets are doing.
 *
 * An opportunity that relieves a bottleneck on an off-track target is worth
 * more than the same opportunity aimed at something already on track. This is
 * what makes the engine gap-driven rather than a static sector ranking.
 */
function urgencyMultiplier(targetsAffected: DiraTarget[], asOf: string): number {
  if (targetsAffected.length === 0) return 1;

  const multipliers = targetsAffected.map(target => {
    const status = assessTarget(target, asOf).status;
    if (status === 'off-track') return 1.35;
    if (status === 'at-risk') return 1.15;
    if (status === 'achieved') return 0.6;
    return 1;
  });

  return multipliers.reduce((sum, value) => sum + value, 0) / multipliers.length;
}

/**
 * Score a single intervention in a single region.
 *
 * The regional shock is scaled by both the region's share of national
 * population and the local severity of the bottleneck: the same cold-chain
 * investment does more where the constraint actually binds, and more where
 * there are more people to feel it.
 */
export function scoreOpportunity(
  template: InterventionTemplate,
  region: DiraRegion,
  targets: DiraTarget[],
  asOf: string = new Date().toISOString(),
): Opportunity {
  const severity = region.constraints[template.nodeId] ?? 0;
  const populationShare = (region.populationM * 1_000_000) / NATIONAL_LEVELS.population;

  // A full relief of a fully-binding constraint is modelled as a 10% national
  // move in that node, scaled down by region size and how binding it is here.
  const nationalShock = 0.1 * severity * Math.max(0.05, populationShare);

  const { effects } = propagate(
    [{ nodeId: template.nodeId, change: nationalShock, label: template.label }],
    OPPORTUNITY_HORIZON_YEARS,
  );

  const jobsEffect = effects['employment.formal'] ?? 0;
  const exportsEffect = effects['trade.exports'] ?? 0;
  const gdpEffect = effects['gdp.total'] ?? 0;
  const linkageCount = Object.entries(effects).filter(
    ([nodeId, value]) => nodeId !== template.nodeId && Math.abs(value) > LINKAGE_THRESHOLD,
  ).length;

  const scores: OpportunityScores = {
    jobs: subScore(jobsEffect, SCORE_SCALE.jobs),
    exports: subScore(exportsEffect, SCORE_SCALE.exports),
    gdp: subScore(gdpEffect, SCORE_SCALE.gdp),
    linkages: subScore(linkageCount, SCORE_SCALE.linkages),
    valueAddition: template.valueAddition,
  };

  const affected = targets.filter(target =>
    target.driverNodes.some(nodeId => Math.abs(effects[nodeId] ?? 0) > TARGET_EFFECT_THRESHOLD),
  );

  const weighted =
    scores.jobs * CRITERION_WEIGHTS.jobs +
    scores.exports * CRITERION_WEIGHTS.exports +
    scores.gdp * CRITERION_WEIGHTS.gdp +
    scores.linkages * CRITERION_WEIGHTS.linkages +
    scores.valueAddition * CRITERION_WEIGHTS.valueAddition;

  const investmentUsd = template.capexPerPercentUsd * (nationalShock * 100);

  return {
    id: `${region.id}:${template.id}`,
    label: template.label,
    labelSw: template.labelSw,
    regionId: region.id,
    regionName: region.name,
    interventionId: template.id,
    nodeId: template.nodeId,
    sectorIds: template.sectorIds,
    reason: `${region.name} shows a ${(severity * 100).toFixed(0)}% severity constraint on ${template.nodeId}`,
    constraintSeverity: severity,
    nationalShock,
    investmentUsd,
    investmentTzs: usdToTzs(investmentUsd),
    jobsCreated: jobsEffect * formalJobsCount(),
    exportImpactUsdPerYear: exportsEffect * NATIONAL_LEVELS.exportsUsd,
    gdpImpactUsd: gdpEffect * NATIONAL_LEVELS.gdpUsd,
    targetsAffected: affected.map(target => target.id),
    scores,
    score: Math.max(0, Math.min(100, weighted * urgencyMultiplier(affected, asOf))),
  };
}

export interface OpportunityQuery {
  /** Only opportunities in this region. */
  regionId?: string;
  /** Only opportunities touching one of these sectors. */
  sectorIds?: string[];
  /** Only opportunities at or below this capital requirement, USD. */
  maxInvestmentUsd?: number;
  /** Only opportunities scoring at least this much. */
  minScore?: number;
  limit?: number;
  asOf?: string;
}

/**
 * Detect opportunities across every region and intervention.
 *
 * Regions only generate an opportunity where they actually record the
 * constraint, so the output is driven by measured bottlenecks rather than by
 * enumerating every combination.
 */
export function detectOpportunities(targets: DiraTarget[], query: OpportunityQuery = {}): Opportunity[] {
  const asOf = query.asOf ?? new Date().toISOString();
  const regions = query.regionId
    ? DIRA_REGIONS.filter(region => region.id === query.regionId)
    : DIRA_REGIONS;

  const opportunities: Opportunity[] = [];
  for (const region of regions) {
    for (const template of INTERVENTION_TEMPLATES) {
      if ((region.constraints[template.nodeId] ?? 0) <= 0) continue;
      if (query.sectorIds?.length && !template.sectorIds.some(id => query.sectorIds?.includes(id))) continue;

      const opportunity = scoreOpportunity(template, region, targets, asOf);
      if (query.maxInvestmentUsd !== undefined && opportunity.investmentUsd > query.maxInvestmentUsd) continue;
      if (query.minScore !== undefined && opportunity.score < query.minScore) continue;

      opportunities.push(opportunity);
    }
  }

  opportunities.sort((a, b) => b.score - a.score);
  return query.limit !== undefined ? opportunities.slice(0, query.limit) : opportunities;
}

/** The strongest opportunities in one region, for the opportunity map. */
export function regionOpportunityProfile(
  regionId: string,
  targets: DiraTarget[],
  asOf: string = new Date().toISOString(),
): { region: DiraRegion | undefined; gaps: Array<{ nodeId: string; severity: number }>; opportunities: Opportunity[] } {
  const region = DIRA_REGIONS.find(candidate => candidate.id === regionId);
  if (!region) return { region: undefined, gaps: [], opportunities: [] };

  const gaps = Object.entries(region.constraints)
    .map(([nodeId, severity]) => ({ nodeId, severity }))
    .sort((a, b) => b.severity - a.severity);

  return { region, gaps, opportunities: detectOpportunities(targets, { regionId, asOf, limit: 5 }) };
}
