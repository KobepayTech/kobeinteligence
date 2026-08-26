/**
 * DiraOS Opportunity Book — the economic-mobilisation half of the system.
 *
 * DiraOS has two equal sides. One asks whether institutions are delivering
 * Dira 2050. This one asks what Tanzanian businesses could build, produce,
 * supply and export in order to get there — which is closer to what the Vision
 * actually calls for, since it treats private delivery as central to
 * implementation rather than incidental to it.
 *
 * Every ministry and every region gets a book: what its market needs, who
 * supplies it today, what the gap is worth, and where in the procurement
 * lifecycle each opportunity currently sits.
 *
 * ## Composition, not a new engine
 *
 * Nothing here computes anything the other modules do not already compute. It
 * joins them: {@link computeMarketGap} for the money, the classification
 * crosswalk for the join keys, the institution register for accountability, and
 * the region layer for place.
 */

import { getProduct, getProductsByInstitution, getProductsBySector } from '@/config/dira/classification';
import { getInstitution } from '@/config/dira/institutions';
import { getDiraRegion, regionPopulationShare } from '@/config/dira/regions';
import {
  computeMarketGap,
  scoreInputsFromGap,
  scoreOpportunityCriteria,
  type MarketGap,
  type OpportunityScore,
} from '@/services/dira/market-gap';
import type { OpportunityStage } from '@/types/dira-structure';
import type { Provenance } from '@/types/dira';
import type { ProductMarket } from '@/types/dira-market';

export type { ProductMarket };

/** One entry in an opportunity book. */
export interface BookEntry {
  productId: string;
  productName: string;
  productNameSw: string;
  sectorId: string;
  gap: MarketGap;
  score: OpportunityScore;
  stage: OpportunityStage;
  /** Institutions that would own or contribute to this. */
  institutionIds: string[];
  provenance: Provenance;
}

/** A ministry's or region's opportunity book. */
export interface OpportunityBook {
  /** Institution id or region id, depending on `scope`. */
  ownerId: string;
  ownerName: string;
  scope: 'institution' | 'region' | 'sector';
  entries: BookEntry[];
  /** Total addressable opportunity across the book, USD/year. */
  totalAddressableUsd: number;
  /** Total public demand budgeted but not yet awarded, USD. */
  totalOpenProcurementUsd: number;
  /** Share of entries resting on official rather than estimated data, 0..1. */
  officialShare: number;
}

/** Build a single book entry from a product market. */
export function buildEntry(market: ProductMarket): BookEntry | null {
  const product = getProduct(market.productId);
  if (!product) return null;

  const gap = computeMarketGap(market.balance, market.feasibility, {
    ...(market.exportMarkets !== undefined ? { exportMarkets: market.exportMarkets } : {}),
    ...(market.procurement !== undefined ? { procurement: market.procurement } : {}),
  });

  return {
    productId: product.id,
    productName: product.name,
    productNameSw: product.nameSw,
    sectorId: product.sectorId,
    gap,
    score: scoreOpportunityCriteria(scoreInputsFromGap(gap, market.diraCriteria)),
    stage: market.stage,
    institutionIds: product.institutionIds,
    provenance: market.balance.provenance,
  };
}

function assemble(
  ownerId: string,
  ownerName: string,
  scope: OpportunityBook['scope'],
  entries: BookEntry[],
): OpportunityBook {
  const sorted = [...entries].sort((a, b) => b.score.total - a.score.total);
  const official = sorted.filter(entry => entry.provenance === 'official').length;

  return {
    ownerId,
    ownerName,
    scope,
    entries: sorted,
    totalAddressableUsd: sorted.reduce((sum, entry) => sum + entry.gap.addressableUsd, 0),
    totalOpenProcurementUsd: sorted.reduce((sum, entry) => sum + entry.gap.procurementOpportunityUsd, 0),
    officialShare: sorted.length > 0 ? official / sorted.length : 0,
  };
}

/**
 * The opportunity book for one institution.
 *
 * Scoped by the products that institution is responsible for, so a Ministry of
 * Water book is about pipes, pumps and treatment rather than everything in the
 * economy.
 */
export function institutionBook(institutionId: string, markets: ProductMarket[]): OpportunityBook | null {
  const institution = getInstitution(institutionId);
  if (!institution) return null;

  const productIds = new Set(getProductsByInstitution(institutionId).map(product => product.id));
  const entries = markets
    .filter(market => productIds.has(market.productId))
    .map(buildEntry)
    .filter((entry): entry is BookEntry => entry !== null);

  return assemble(institutionId, institution.name, 'institution', entries);
}

/**
 * The opportunity book for one region.
 *
 * A national market gap is scaled to the region by population share, and by
 * how well the region's existing sector strengths match the product. The same
 * opportunity is genuinely worth different amounts in different places, and a
 * book that reports the national figure everywhere is telling every region the
 * same thing — which is the failure mode a regional layer exists to fix.
 */
export function regionBook(regionId: string, markets: ProductMarket[]): OpportunityBook | null {
  const region = getDiraRegion(regionId);
  if (!region) return null;

  const share = regionPopulationShare(regionId);

  const entries = markets
    .map(buildEntry)
    .filter((entry): entry is BookEntry => entry !== null)
    .map(entry => {
      // A region already strong in the sector can capture more than its
      // population share; one with no base captures less.
      const advantage = region.sectorStrengths.includes(entry.sectorId) ? 1.5 : 0.6;
      const regionalShare = Math.min(1, share * advantage);

      return {
        ...entry,
        gap: {
          ...entry.gap,
          domesticDemand: entry.gap.domesticDemand * regionalShare,
          importSubstitutionUsd: entry.gap.importSubstitutionUsd * regionalShare,
          exportOpportunityUsd: entry.gap.exportOpportunityUsd * regionalShare,
          procurementOpportunityUsd: entry.gap.procurementOpportunityUsd * regionalShare,
          addressableUsd: entry.gap.addressableUsd * regionalShare,
        },
      };
    });

  return assemble(regionId, region.name, 'region', entries);
}

/** The opportunity book for a Dira transformation sector. */
export function sectorBook(sectorId: string, markets: ProductMarket[]): OpportunityBook | null {
  const productIds = new Set(getProductsBySector(sectorId).map(product => product.id));
  if (productIds.size === 0) return null;

  const entries = markets
    .filter(market => productIds.has(market.productId))
    .map(buildEntry)
    .filter((entry): entry is BookEntry => entry !== null);

  return assemble(sectorId, sectorId, 'sector', entries);
}

export interface BookQuery {
  /** Only entries at or below this capital-equivalent opportunity, USD. */
  maxAddressableUsd?: number;
  /** Only entries at or above this score. */
  minScore?: number;
  /** Only entries at these lifecycle stages. */
  stages?: OpportunityStage[];
  limit?: number;
}

/**
 * Filter a book.
 *
 * Supports the questions a business actually asks — "what can I enter before
 * the tender opens?", "what is under my capital ceiling?" — rather than only
 * ranking everything by size.
 */
export function queryBook(book: OpportunityBook, query: BookQuery): BookEntry[] {
  let entries = book.entries;

  if (query.maxAddressableUsd !== undefined) {
    entries = entries.filter(entry => entry.gap.addressableUsd <= (query.maxAddressableUsd ?? Infinity));
  }
  if (query.minScore !== undefined) {
    entries = entries.filter(entry => entry.score.total >= (query.minScore ?? 0));
  }
  if (query.stages?.length) {
    const stages = new Set(query.stages);
    entries = entries.filter(entry => stages.has(entry.stage));
  }

  return query.limit !== undefined ? entries.slice(0, query.limit) : entries;
}

/**
 * A missed opportunity: demand Tanzania meets from abroad but realistically
 * could not.
 *
 * Reported as its own object because it is the finding a ministry acts on, and
 * because separating it from the general book keeps the honest distinction
 * visible — an import that fails the feasibility screen never appears here at
 * all, however large it is.
 */
export interface MissedOpportunity {
  productId: string;
  productName: string;
  annualDemandUsd: number;
  localSupplyUsd: number;
  importsUsd: number;
  /** Imports that pass the feasibility screen, USD/year. */
  realisticallyReplaceableUsd: number;
  feasibilityBand: MarketGap['feasibility']['band'];
  institutionIds: string[];
}

/** Missed opportunities across a set of markets, largest first. */
export function missedOpportunities(markets: ProductMarket[], minUsd = 0): MissedOpportunity[] {
  return markets
    .map(market => {
      const entry = buildEntry(market);
      if (!entry) return null;

      return {
        productId: entry.productId,
        productName: entry.productName,
        annualDemandUsd: entry.gap.domesticDemand,
        localSupplyUsd: market.balance.domesticProduction,
        importsUsd: market.balance.imports,
        realisticallyReplaceableUsd: entry.gap.importSubstitutionUsd,
        feasibilityBand: entry.gap.feasibility.band,
        institutionIds: entry.institutionIds,
      };
    })
    .filter((entry): entry is MissedOpportunity => entry !== null)
    .filter(entry => entry.realisticallyReplaceableUsd > minUsd)
    .sort((a, b) => b.realisticallyReplaceableUsd - a.realisticallyReplaceableUsd);
}
