/**
 * DiraOS Market Gap Engine.
 *
 * Turns DiraOS from a system that asks *"are we reaching the 2050 targets?"*
 * into one that also asks *"what does Tanzania need, who supplies it today,
 * and what could Tanzanian businesses supply instead?"*
 *
 * ## The identity everything rests on
 *
 * For any product, apparent domestic demand is an accounting identity:
 *
 *     demand = domestic production + imports − exports ± inventory change
 *
 * From it fall three distinct opportunities, which must not be added together
 * carelessly because they overlap:
 *
 * - **Import substitution** — demand currently met from abroad that Tanzania
 *   could realistically meet itself
 * - **Export gap** — foreign demand Tanzania could plausibly win a larger
 *   share of
 * - **Procurement gap** — public demand already budgeted but not yet awarded
 *
 * ## The distinction that makes this honest
 *
 * The naive version of this engine reads every import as a missed opportunity
 * and tells a country importing jet engines that it has a jet-engine industry
 * waiting to be built. That is worse than useless — it sends capital at things
 * the country cannot competitively make.
 *
 * So no import becomes an opportunity until it passes a
 * {@link FeasibilityInputs} assessment: local inputs, technology difficulty,
 * existing skills, achievable scale. The output is a *realistically
 * substitutable* share, not the import bill.
 */

import type { Provenance } from '@/types/dira';
import type {
  ExportMarket,
  FeasibilityInputs,
  MarketBalance,
  ProcurementPosition,
  ProductCodes,
} from '@/types/dira-market';

export type { ExportMarket, FeasibilityInputs, MarketBalance, ProcurementPosition, ProductCodes };

/** Weights over the feasibility criteria. */
const FEASIBILITY_WEIGHTS = {
  localInputs: 0.3,
  technologyAccessibility: 0.25,
  existingSkills: 0.2,
  achievableScale: 0.2,
  strategicValue: 0.05,
} as const;

/**
 * Feasibility below which an import is not treated as substitutable at all.
 *
 * Without a floor, a 5%-feasible product still yields a headline number, and
 * headline numbers get quoted.
 */
const FEASIBILITY_FLOOR = 0.35;

export type FeasibilityBand = 'very-high' | 'high' | 'moderate' | 'low' | 'not-viable';

export interface FeasibilityAssessment {
  score: number;
  band: FeasibilityBand;
  /** Share of imports treated as realistically substitutable, 0..1. */
  substitutableShare: number;
  /** What drove the verdict, weakest constraint first. */
  constraints: string[];
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function band(score: number): FeasibilityBand {
  if (score < FEASIBILITY_FLOOR) return 'not-viable';
  if (score >= 0.8) return 'very-high';
  if (score >= 0.65) return 'high';
  if (score >= 0.5) return 'moderate';
  return 'low';
}

/**
 * Can Tanzania realistically make this?
 *
 * The substitutable share is the feasibility score itself rather than 1.0 above
 * some threshold: a moderately feasible product is partly substitutable, not
 * wholly. Below the floor it is zero — a distinction that matters, because the
 * alternative is an opportunity book full of things nobody can build.
 */
export function assessFeasibility(inputs: FeasibilityInputs): FeasibilityAssessment {
  const values = {
    localInputs: clamp01(inputs.localInputs),
    technologyAccessibility: clamp01(inputs.technologyAccessibility),
    existingSkills: clamp01(inputs.existingSkills),
    achievableScale: clamp01(inputs.achievableScale),
    strategicValue: clamp01(inputs.strategicValue),
  };

  const score =
    values.localInputs * FEASIBILITY_WEIGHTS.localInputs +
    values.technologyAccessibility * FEASIBILITY_WEIGHTS.technologyAccessibility +
    values.existingSkills * FEASIBILITY_WEIGHTS.existingSkills +
    values.achievableScale * FEASIBILITY_WEIGHTS.achievableScale +
    values.strategicValue * FEASIBILITY_WEIGHTS.strategicValue;

  const resolved = band(score);

  const labels: Record<keyof typeof values, string> = {
    localInputs: 'local raw materials',
    technologyAccessibility: 'technology accessibility',
    existingSkills: 'existing skills',
    achievableScale: 'achievable scale',
    strategicValue: 'strategic value',
  };

  const constraints = (Object.keys(values) as Array<keyof typeof values>)
    .filter(key => values[key] < 0.5)
    .sort((a, b) => values[a] - values[b])
    .map(key => `${labels[key]} is weak (${(values[key] * 100).toFixed(0)}%)`);

  return {
    score,
    band: resolved,
    substitutableShare: resolved === 'not-viable' ? 0 : score,
    constraints:
      constraints.length > 0 ? constraints : ['no binding constraint — production is plausible today'],
  };
}

export interface ExportGap {
  partner: string;
  partnerName: string;
  currentShare: number;
  attainableShare: number;
  /** Additional annual exports if the attainable share were reached, USD. */
  opportunityUsd: number;
}

/**
 * Export headroom by partner market.
 *
 * Only counts headroom above the share already held, and never returns a
 * negative opportunity: a market where Tanzania already exceeds its attainable
 * share is a market to defend, not an opportunity to chase.
 */
export function exportGaps(markets: ExportMarket[]): ExportGap[] {
  return markets
    .map(market => {
      const currentShare = market.partnerImports > 0 ? market.tanzaniaExports / market.partnerImports : 0;
      const attainable = clamp01(market.attainableShare);
      const headroom = Math.max(0, attainable - currentShare);

      return {
        partner: market.partner,
        partnerName: market.partnerName,
        currentShare,
        attainableShare: attainable,
        opportunityUsd: headroom * market.partnerImports,
      };
    })
    .sort((a, b) => b.opportunityUsd - a.opportunityUsd);
}

export interface SupplierShare {
  supplier: string;
  awardedUsd: number;
  /** Share of awarded value, 0..1. */
  share: number;
}

/**
 * Who currently controls a public market.
 *
 * Concentration is the Herfindahl index over awarded shares: a market with one
 * dominant incumbent is a different proposition from a fragmented one, and a
 * business deserves to know which it is walking into.
 */
export function supplierConcentration(position: ProcurementPosition): {
  shares: SupplierShare[];
  herfindahl: number;
  topShare: number;
} {
  const suppliers = position.supplierShares ?? [];
  const total = suppliers.reduce((sum, entry) => sum + entry.awardedUsd, 0);

  if (total <= 0) return { shares: [], herfindahl: 0, topShare: 0 };

  const shares = suppliers
    .map(entry => ({ supplier: entry.supplier, awardedUsd: entry.awardedUsd, share: entry.awardedUsd / total }))
    .sort((a, b) => b.share - a.share);

  return {
    shares,
    herfindahl: shares.reduce((sum, entry) => sum + entry.share ** 2, 0),
    topShare: shares[0]?.share ?? 0,
  };
}

export interface MarketGap {
  productId: string;
  productName: string;
  /** Apparent domestic demand, USD. */
  domesticDemand: number;
  /** Share of demand met from imports, 0..1. */
  importDependence: number;
  feasibility: FeasibilityAssessment;
  /** Imports Tanzania could realistically displace, USD/year. */
  importSubstitutionUsd: number;
  /** Additional exports available across partner markets, USD/year. */
  exportOpportunityUsd: number;
  /** Public demand budgeted but not yet awarded, USD. */
  procurementOpportunityUsd: number;
  /**
   * Total addressable opportunity, USD/year.
   *
   * Import substitution and the procurement gap overlap — public buyers are
   * part of domestic demand — so the procurement figure is only added to the
   * extent it is not already counted inside the substitutable imports.
   */
  addressableUsd: number;
  provenance: Provenance;
  year: number;
}

/**
 * Compute the market gap for one product.
 *
 * Returns zeros rather than negative or infinite values on degenerate input:
 * a product with no measured demand has no measurable opportunity, and saying
 * so is better than dividing by zero and reporting something spurious.
 */
export function computeMarketGap(
  balance: MarketBalance,
  feasibility: FeasibilityInputs,
  options: { exportMarkets?: ExportMarket[]; procurement?: ProcurementPosition } = {},
): MarketGap {
  const inventory = balance.inventoryChange ?? 0;
  const domesticDemand = Math.max(
    0,
    balance.domesticProduction + balance.imports - balance.exports - inventory,
  );

  const assessment = assessFeasibility(feasibility);
  const importDependence = domesticDemand > 0 ? clamp01(balance.imports / domesticDemand) : 0;
  const importSubstitutionUsd = Math.max(0, balance.imports) * assessment.substitutableShare;

  const exportOpportunityUsd = exportGaps(options.exportMarkets ?? []).reduce(
    (sum, gap) => sum + gap.opportunityUsd,
    0,
  );

  const procurementOpportunityUsd = Math.max(0, options.procurement?.openUsd ?? 0);

  // Public procurement is part of domestic demand, so some of it is already
  // inside the substitutable-import figure. Only the portion that is not
  // import-supplied is additive; the rest would be double counting.
  const domesticallySuppliedShare = 1 - importDependence;
  const additionalProcurement = procurementOpportunityUsd * domesticallySuppliedShare;

  return {
    productId: balance.productId,
    productName: balance.productName,
    domesticDemand,
    importDependence,
    feasibility: assessment,
    importSubstitutionUsd,
    exportOpportunityUsd,
    procurementOpportunityUsd,
    addressableUsd: importSubstitutionUsd + exportOpportunityUsd + additionalProcurement,
    provenance: balance.provenance,
    year: balance.year,
  };
}

/**
 * The five criteria Dira 2050 sets for prioritising sectors, plus the market
 * facts a business needs, weighted into a single comparable score.
 */
export const OPPORTUNITY_SCORE_WEIGHTS = {
  marketSize: 0.2,
  domesticSupplyGap: 0.15,
  exportPotential: 0.15,
  jobCreation: 0.1,
  valueAddition: 0.1,
  sectorLinkages: 0.1,
  regionalAdvantage: 0.05,
  easeOfProduction: 0.05,
  investmentFeasibility: 0.05,
  strategicImportance: 0.05,
} as const;

export type OpportunityScoreInputs = Record<keyof typeof OPPORTUNITY_SCORE_WEIGHTS, number>;

export interface OpportunityScore {
  total: number;
  /** Per-criterion contribution to the total, largest first. */
  contributions: Array<{ criterion: keyof typeof OPPORTUNITY_SCORE_WEIGHTS; value: number; contribution: number }>;
}

/**
 * Score an opportunity on the Dira 2050 prioritisation framework.
 *
 * Inputs are 0..100 per criterion; the result is 0..100. Contributions are
 * returned so a score can always be explained — a ranking a ministry cannot
 * interrogate is a ranking it will not act on.
 */
export function scoreOpportunityCriteria(inputs: OpportunityScoreInputs): OpportunityScore {
  const criteria = Object.keys(OPPORTUNITY_SCORE_WEIGHTS) as Array<keyof typeof OPPORTUNITY_SCORE_WEIGHTS>;

  const contributions = criteria
    .map(criterion => {
      const value = Math.max(0, Math.min(100, inputs[criterion]));
      return { criterion, value, contribution: value * OPPORTUNITY_SCORE_WEIGHTS[criterion] };
    })
    .sort((a, b) => b.contribution - a.contribution);

  return {
    total: contributions.reduce((sum, entry) => sum + entry.contribution, 0),
    contributions,
  };
}

/**
 * Derive score inputs from a computed market gap.
 *
 * The market-facing criteria come straight from the gap; the Dira criteria
 * (jobs, value addition, linkages, strategic importance) still have to be
 * supplied, because nothing in a trade balance tells you how many jobs a plant
 * creates.
 */
export function scoreInputsFromGap(
  gap: MarketGap,
  diraCriteria: Pick<
    OpportunityScoreInputs,
    'jobCreation' | 'valueAddition' | 'sectorLinkages' | 'regionalAdvantage' | 'strategicImportance'
  >,
  scale: { marketSizeReferenceUsd?: number } = {},
): OpportunityScoreInputs {
  // A market of this size scores 100 on market size; larger ones saturate.
  const reference = scale.marketSizeReferenceUsd ?? 500_000_000;

  return {
    marketSize: Math.min(100, (gap.domesticDemand / reference) * 100),
    domesticSupplyGap: gap.importDependence * 100,
    exportPotential: Math.min(100, (gap.exportOpportunityUsd / reference) * 100),
    easeOfProduction: gap.feasibility.score * 100,
    investmentFeasibility: gap.feasibility.score * 100,
    ...diraCriteria,
  };
}
