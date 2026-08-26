/**
 * Product classification crosswalk.
 *
 * This is the least glamorous file in DiraOS and one of the most important.
 * Every data source the opportunity engine needs speaks a different language:
 *
 * | Source                 | Speaks   |
 * |------------------------|----------|
 * | UN Comtrade (trade)    | HS       |
 * | NBS supply/use tables  | CPC      |
 * | Industry statistics    | ISIC     |
 * | NeST procurement       | UNSPSC   |
 * | EU TED tenders         | CPV      |
 *
 * Without a crosswalk, a tender for HDPE pipes, the import line for HDPE pipes,
 * and the factory that could make them are three unrelated rows in three
 * unrelated systems. With one, they are a market gap.
 *
 * ## Scope and honesty
 *
 * A full HS↔CPC↔ISIC↔UNSPSC↔CPV crosswalk is tens of thousands of rows and is
 * published by UNSD and the EU. This file holds a **curated subset** covering
 * the products the Dira 2050 targets actually turn on, and
 * {@link isCrosswalkComplete} reports which systems a product is mapped in, so
 * a partial mapping cannot silently look like a complete one.
 *
 * Load the official concordance tables to go further; the shape here is
 * designed to receive them without changing.
 */

import type { ProductCodes } from '@/types/dira-market';

/** A product DiraOS tracks across trade, production and procurement. */
export interface ClassifiedProduct {
  id: string;
  name: string;
  nameSw: string;
  codes: ProductCodes;
  /** Dira 2050 transformation sector this product belongs to. */
  sectorId: string;
  /** Institutions plausibly responsible, by id. Many-to-many by design. */
  institutionIds: string[];
  /** Twin node the product's supply capacity maps onto, where one exists. */
  twinNodeId?: string;
}

/**
 * Curated product set.
 *
 * Chosen for coverage of the quantified Dira targets rather than for breadth:
 * these are the goods and services whose supply gaps bear directly on food
 * production, electricity per capita, formal employment and digital
 * government.
 */
export const CLASSIFIED_PRODUCTS: ClassifiedProduct[] = [
  {
    id: 'hdpe-pipe',
    name: 'HDPE pipes and fittings',
    nameSw: 'Mabomba ya HDPE',
    codes: { hs: '3917', cpc: '36320', isic: '2220', unspsc: '40170000', cpv: '44160000' },
    sectorId: 'sector-manufacturing',
    institutionIds: ['mow', 'moit'],
  },
  {
    id: 'water-pump',
    name: 'Water pumps',
    nameSw: 'Pampu za maji',
    codes: { hs: '8413', cpc: '43220', isic: '2813', unspsc: '40151500', cpv: '42122000' },
    sectorId: 'sector-manufacturing',
    institutionIds: ['mow', 'moa'],
  },
  {
    id: 'fertiliser',
    name: 'Mineral fertilisers',
    nameSw: 'Mbolea',
    codes: { hs: '3105', cpc: '34613', isic: '2012', unspsc: '10171500', cpv: '24440000' },
    sectorId: 'sector-agriculture',
    institutionIds: ['moa'],
    twinNodeId: 'agriculture.productivity',
  },
  {
    id: 'edible-oil',
    name: 'Edible vegetable oils',
    nameSw: 'Mafuta ya kula',
    codes: { hs: '1512', cpc: '21690', isic: '1040', unspsc: '50151500', cpv: '15400000' },
    sectorId: 'sector-agriculture',
    institutionIds: ['moa', 'moit'],
    twinNodeId: 'agroprocessing.capacity',
  },
  {
    id: 'milled-cereals',
    name: 'Milled cereals and flour',
    nameSw: 'Nafaka zilizosagwa',
    codes: { hs: '1101', cpc: '23110', isic: '1061', unspsc: '50221200', cpv: '15610000' },
    sectorId: 'sector-agriculture',
    institutionIds: ['moa', 'moit'],
    twinNodeId: 'agroprocessing.capacity',
  },
  {
    id: 'cold-storage-equipment',
    name: 'Refrigeration and cold-chain equipment',
    nameSw: 'Vifaa vya kuhifadhi kwa baridi',
    codes: { hs: '8418', cpc: '43912', isic: '2825', unspsc: '40101700', cpv: '42513000' },
    sectorId: 'sector-manufacturing',
    institutionIds: ['moa', 'moit'],
    twinNodeId: 'agroprocessing.capacity',
  },
  {
    id: 'solar-pv',
    name: 'Solar photovoltaic modules',
    nameSw: 'Paneli za umeme wa jua',
    codes: { hs: '8541', cpc: '47160', isic: '2610', unspsc: '26111700', cpv: '09331000' },
    sectorId: 'sector-manufacturing',
    institutionIds: ['moe'],
    twinNodeId: 'energy.generation',
  },
  {
    id: 'transformers',
    name: 'Electrical transformers',
    nameSw: 'Transfoma za umeme',
    codes: { hs: '8504', cpc: '46121', isic: '2710', unspsc: '26111600', cpv: '31170000' },
    sectorId: 'sector-manufacturing',
    institutionIds: ['moe'],
    twinNodeId: 'energy.generation',
  },
  {
    id: 'cement',
    name: 'Cement',
    nameSw: 'Saruji',
    codes: { hs: '2523', cpc: '37440', isic: '2394', unspsc: '30111500', cpv: '44111200' },
    sectorId: 'sector-construction',
    institutionIds: ['mowt', 'moit'],
    twinNodeId: 'construction.output',
  },
  {
    id: 'steel-products',
    name: 'Iron and steel products',
    nameSw: 'Bidhaa za chuma',
    codes: { hs: '7214', cpc: '41243', isic: '2410', unspsc: '30102900', cpv: '44300000' },
    sectorId: 'sector-manufacturing',
    institutionIds: ['moit', 'mowt'],
  },
  {
    id: 'pharmaceuticals',
    name: 'Essential medicines',
    nameSw: 'Dawa muhimu',
    codes: { hs: '3004', cpc: '35260', isic: '2100', unspsc: '51000000', cpv: '33600000' },
    sectorId: 'sector-manufacturing',
    institutionIds: ['moh'],
    twinNodeId: 'health.services',
  },
  {
    id: 'network-equipment',
    name: 'Telecommunications network equipment',
    nameSw: 'Vifaa vya mtandao wa mawasiliano',
    codes: { hs: '8517', cpc: '47220', isic: '2630', unspsc: '43222600', cpv: '32400000' },
    sectorId: 'sector-services',
    institutionIds: ['moict'],
    twinNodeId: 'digital.adoption',
  },
  {
    id: 'software-services',
    name: 'Software and IT services',
    nameSw: 'Huduma za programu na TEHAMA',
    codes: { cpc: '83140', isic: '6201', unspsc: '81111500', cpv: '72000000' },
    sectorId: 'sector-services',
    institutionIds: ['moict'],
    twinNodeId: 'digital.gov_services',
  },
  {
    id: 'construction-services',
    name: 'Civil construction services',
    nameSw: 'Huduma za ujenzi',
    codes: { cpc: '54121', isic: '4210', unspsc: '72141100', cpv: '45200000' },
    sectorId: 'sector-construction',
    institutionIds: ['mowt', 'polrag'],
    twinNodeId: 'construction.output',
  },
];

/** Every classification system DiraOS joins on. */
export const CLASSIFICATION_SYSTEMS = ['hs', 'cpc', 'isic', 'unspsc', 'cpv'] as const;
export type ClassificationSystem = (typeof CLASSIFICATION_SYSTEMS)[number];

/** Look up a product by DiraOS id. */
export function getProduct(id: string): ClassifiedProduct | undefined {
  return CLASSIFIED_PRODUCTS.find(product => product.id === id);
}

/**
 * Find the product a foreign code refers to.
 *
 * HS codes are hierarchical, so a six-digit trade line matches a four-digit
 * heading in the crosswalk. Matching by prefix is what lets a detailed
 * Comtrade record join a coarser mapping instead of falling on the floor.
 */
export function findByCode(system: ClassificationSystem, code: string): ClassifiedProduct | undefined {
  const normalised = code.trim();
  if (normalised.length === 0) return undefined;

  const exact = CLASSIFIED_PRODUCTS.find(product => product.codes[system] === normalised);
  if (exact) return exact;

  return CLASSIFIED_PRODUCTS.find(product => {
    const mapped = product.codes[system];
    return mapped !== undefined && normalised.startsWith(mapped);
  });
}

/** Translate a code from one system to another, via the crosswalk. */
export function translateCode(
  from: ClassificationSystem,
  code: string,
  to: ClassificationSystem,
): string | undefined {
  return findByCode(from, code)?.codes[to];
}

/** Products belonging to a Dira transformation sector. */
export function getProductsBySector(sectorId: string): ClassifiedProduct[] {
  return CLASSIFIED_PRODUCTS.filter(product => product.sectorId === sectorId);
}

/** Products an institution is concerned with. */
export function getProductsByInstitution(institutionId: string): ClassifiedProduct[] {
  return CLASSIFIED_PRODUCTS.filter(product => product.institutionIds.includes(institutionId));
}

/**
 * Which systems a product is mapped in, and which are missing.
 *
 * A product with no HS code cannot be matched to trade data; one with no UNSPSC
 * cannot be matched to procurement. Reporting the holes is what stops a partial
 * crosswalk from producing a confidently wrong market gap.
 */
export function isCrosswalkComplete(product: ClassifiedProduct): {
  complete: boolean;
  mapped: ClassificationSystem[];
  missing: ClassificationSystem[];
} {
  const mapped = CLASSIFICATION_SYSTEMS.filter(system => product.codes[system] !== undefined);
  const missing = CLASSIFICATION_SYSTEMS.filter(system => product.codes[system] === undefined);
  return { complete: missing.length === 0, mapped, missing };
}

/** Products that cannot be joined to trade data, and so have no import gap. */
export function productsWithoutTradeCodes(): ClassifiedProduct[] {
  return CLASSIFIED_PRODUCTS.filter(product => product.codes.hs === undefined);
}
