/**
 * Data shapes for the DiraOS Market Gap Engine.
 *
 * These live in the types layer, not in `services`, because `config` declares
 * product markets and classification codes and may not import from a higher
 * layer. Computation over these shapes stays in
 * `src/services/dira/market-gap.ts`; only the shapes are here.
 */

import type { Provenance } from '@/types/dira';
import type { OpportunityStage } from '@/types/dira-structure';

/** Where a product sits in each classification system, for joining datasets. */
export interface ProductCodes {
  /** Harmonised System — trade statistics (Comtrade). */
  hs?: string;
  /** Central Product Classification — production statistics. */
  cpc?: string;
  /** International Standard Industrial Classification — industry. */
  isic?: string;
  /** UN Standard Products and Services Code — procurement. */
  unspsc?: string;
  /** Common Procurement Vocabulary — EU tenders. */
  cpv?: string;
}

/** The trade and production picture for one product, in a common currency. */
export interface MarketBalance {
  productId: string;
  productName: string;
  codes: ProductCodes;
  /** Annual domestic production, USD. */
  domesticProduction: number;
  /** Annual imports, USD. */
  imports: number;
  /** Annual exports, USD. */
  exports: number;
  /** Change in inventories over the year, USD. Positive means stock built up. */
  inventoryChange?: number;
  /** Reference year. */
  year: number;
  provenance: Provenance;
  source?: string;
}

/**
 * What determines whether Tanzania could realistically make something.
 *
 * Every field is 0..1. They are deliberately few and deliberately blunt: this
 * is a screening filter that stops nonsense opportunities reaching a
 * decision-maker, not an industrial feasibility study.
 */
export interface FeasibilityInputs {
  /** Availability of the raw materials locally. */
  localInputs: number;
  /** How hard the technology is. 1 means trivially easy. */
  technologyAccessibility: number;
  /** Existing workforce skills for this production. */
  existingSkills: number;
  /** Whether domestic demand supports an efficient plant. */
  achievableScale: number;
  /** Strategic weight in Dira 2050, used as a tie-breaker, not a driver. */
  strategicValue: number;
}

/** Foreign demand for a product, for the export side. */
export interface ExportMarket {
  /** ISO country or bloc code. */
  partner: string;
  partnerName: string;
  /** Annual imports by that partner, USD. */
  partnerImports: number;
  /** Tanzania's current exports to that partner, USD. */
  tanzaniaExports: number;
  /**
   * Share DiraOS treats as realistically winnable by 2030, 0..1. A judgement
   * about competitiveness and logistics, not a forecast.
   */
  attainableShare: number;
}

/** Public demand already budgeted, from procurement data. */
export interface ProcurementPosition {
  /** Value awarded over the reference period, USD. */
  awardedUsd: number;
  /** Value planned or tendered but not yet awarded, USD. */
  openUsd: number;
  /** Award value by supplier, for market-share analysis. */
  supplierShares?: Array<{ supplier: string; awardedUsd: number }>;
}

/** Everything known about one product's market, as declared in config. */
export interface ProductMarket {
  productId: string;
  balance: MarketBalance;
  feasibility: FeasibilityInputs;
  exportMarkets?: ExportMarket[];
  procurement?: ProcurementPosition;
  /** Where the largest current opportunity sits in the lifecycle. */
  stage: OpportunityStage;
  /**
   * Dira criteria a trade balance cannot supply — jobs, value addition,
   * linkages, strategic weight. 0..100 each.
   */
  diraCriteria: {
    jobCreation: number;
    valueAddition: number;
    sectorLinkages: number;
    regionalAdvantage: number;
    strategicImportance: number;
  };
}
