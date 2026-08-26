/**
 * Illustrative product markets, for bringing the Opportunity Book up before
 * the data connectors are live.
 *
 * **Every number in this file is a seed estimate.** None is a Tanzanian trade
 * statistic, production figure or procurement value. They exist so the
 * Market Gap Engine, the opportunity books and the panels can be exercised end
 * to end, and so the shape a real ingestion has to produce is unambiguous.
 *
 * They are chosen to exercise the distinctions the engine exists to make:
 *
 * - things Tanzania plainly could make (edible oil, cement, milled cereals)
 * - things it plainly could not at scale (pharmaceuticals at full spectrum,
 *   network equipment) — these must score as *not viable*, not as large
 *   opportunities, however big the import bill
 * - services with no HS code, which have a procurement gap but no import gap
 *
 * Replace wholesale once `connectors.ts` sources are ingesting. Nothing else
 * imports this file except the seed store.
 */

import type { ProductMarket } from '@/types/dira-market';

const SEED_YEAR = 2029;

/** Marker so seed markets can never be mistaken for measured ones. */
export const SEED_MARKET_SOURCE = 'DiraOS seed market — not a trade or production statistic';

export const SEED_PRODUCT_MARKETS: ProductMarket[] = [
  {
    productId: 'edible-oil',
    stage: 'planned',
    balance: {
      productId: 'edible-oil',
      productName: 'Edible vegetable oils',
      codes: { hs: '1512' },
      domesticProduction: 210_000_000,
      imports: 470_000_000,
      exports: 15_000_000,
      year: SEED_YEAR,
      provenance: 'seed-estimate',
      source: SEED_MARKET_SOURCE,
    },
    // Sunflower is grown at scale domestically and the processing technology is
    // widely available — the textbook substitution case.
    feasibility: {
      localInputs: 0.9,
      technologyAccessibility: 0.85,
      existingSkills: 0.75,
      achievableScale: 0.85,
      strategicValue: 0.9,
    },
    exportMarkets: [
      { partner: 'KEN', partnerName: 'Kenya', partnerImports: 400_000_000, tanzaniaExports: 12_000_000, attainableShare: 0.12 },
      { partner: 'COD', partnerName: 'DR Congo', partnerImports: 260_000_000, tanzaniaExports: 6_000_000, attainableShare: 0.15 },
    ],
    procurement: { awardedUsd: 18_000_000, openUsd: 6_000_000 },
    diraCriteria: {
      jobCreation: 85,
      valueAddition: 80,
      sectorLinkages: 85,
      regionalAdvantage: 80,
      strategicImportance: 90,
    },
  },
  {
    productId: 'milled-cereals',
    stage: 'open',
    balance: {
      productId: 'milled-cereals',
      productName: 'Milled cereals and flour',
      codes: { hs: '1101' },
      domesticProduction: 640_000_000,
      imports: 120_000_000,
      exports: 45_000_000,
      year: SEED_YEAR,
      provenance: 'seed-estimate',
      source: SEED_MARKET_SOURCE,
    },
    feasibility: {
      localInputs: 0.95,
      technologyAccessibility: 0.9,
      existingSkills: 0.85,
      achievableScale: 0.8,
      strategicValue: 0.85,
    },
    exportMarkets: [
      { partner: 'KEN', partnerName: 'Kenya', partnerImports: 300_000_000, tanzaniaExports: 30_000_000, attainableShare: 0.2 },
    ],
    procurement: { awardedUsd: 42_000_000, openUsd: 14_000_000 },
    diraCriteria: {
      jobCreation: 80,
      valueAddition: 65,
      sectorLinkages: 80,
      regionalAdvantage: 85,
      strategicImportance: 88,
    },
  },
  {
    productId: 'fertiliser',
    stage: 'upcoming',
    balance: {
      productId: 'fertiliser',
      productName: 'Mineral fertilisers',
      codes: { hs: '3105' },
      domesticProduction: 40_000_000,
      imports: 310_000_000,
      exports: 2_000_000,
      year: SEED_YEAR,
      provenance: 'seed-estimate',
      source: SEED_MARKET_SOURCE,
    },
    // Feedstock and plant scale are the binding constraints — partly, not
    // wholly, substitutable.
    feasibility: {
      localInputs: 0.45,
      technologyAccessibility: 0.5,
      existingSkills: 0.4,
      achievableScale: 0.6,
      strategicValue: 0.95,
    },
    procurement: { awardedUsd: 90_000_000, openUsd: 35_000_000 },
    diraCriteria: {
      jobCreation: 55,
      valueAddition: 70,
      sectorLinkages: 90,
      regionalAdvantage: 55,
      strategicImportance: 95,
    },
  },
  {
    productId: 'cement',
    stage: 'implementing',
    balance: {
      productId: 'cement',
      productName: 'Cement',
      codes: { hs: '2523' },
      domesticProduction: 780_000_000,
      imports: 60_000_000,
      exports: 90_000_000,
      year: SEED_YEAR,
      provenance: 'seed-estimate',
      source: SEED_MARKET_SOURCE,
    },
    feasibility: {
      localInputs: 0.95,
      technologyAccessibility: 0.8,
      existingSkills: 0.85,
      achievableScale: 0.9,
      strategicValue: 0.7,
    },
    exportMarkets: [
      { partner: 'COD', partnerName: 'DR Congo', partnerImports: 380_000_000, tanzaniaExports: 70_000_000, attainableShare: 0.3 },
      { partner: 'RWA', partnerName: 'Rwanda', partnerImports: 120_000_000, tanzaniaExports: 15_000_000, attainableShare: 0.25 },
    ],
    procurement: { awardedUsd: 140_000_000, openUsd: 40_000_000 },
    diraCriteria: {
      jobCreation: 60,
      valueAddition: 60,
      sectorLinkages: 85,
      regionalAdvantage: 70,
      strategicImportance: 70,
    },
  },
  {
    productId: 'hdpe-pipe',
    stage: 'open',
    balance: {
      productId: 'hdpe-pipe',
      productName: 'HDPE pipes and fittings',
      codes: { hs: '3917' },
      domesticProduction: 170_000_000,
      imports: 250_000_000,
      exports: 8_000_000,
      year: SEED_YEAR,
      provenance: 'seed-estimate',
      source: SEED_MARKET_SOURCE,
    },
    feasibility: {
      localInputs: 0.4,
      technologyAccessibility: 0.75,
      existingSkills: 0.7,
      achievableScale: 0.75,
      strategicValue: 0.7,
    },
    procurement: { awardedUsd: 120_000_000, openUsd: 55_000_000 },
    diraCriteria: {
      jobCreation: 55,
      valueAddition: 65,
      sectorLinkages: 70,
      regionalAdvantage: 50,
      strategicImportance: 75,
    },
  },
  {
    productId: 'solar-pv',
    stage: 'planned',
    balance: {
      productId: 'solar-pv',
      productName: 'Solar photovoltaic modules',
      codes: { hs: '8541' },
      domesticProduction: 12_000_000,
      imports: 190_000_000,
      exports: 1_000_000,
      year: SEED_YEAR,
      provenance: 'seed-estimate',
      source: SEED_MARKET_SOURCE,
    },
    // Cell manufacture is out of reach; module assembly is not. The middling
    // score reflects that split rather than pretending either extreme.
    feasibility: {
      localInputs: 0.2,
      technologyAccessibility: 0.45,
      existingSkills: 0.4,
      achievableScale: 0.55,
      strategicValue: 0.85,
    },
    procurement: { awardedUsd: 60_000_000, openUsd: 30_000_000 },
    diraCriteria: {
      jobCreation: 50,
      valueAddition: 60,
      sectorLinkages: 75,
      regionalAdvantage: 45,
      strategicImportance: 90,
    },
  },
  {
    productId: 'network-equipment',
    stage: 'open',
    balance: {
      productId: 'network-equipment',
      productName: 'Telecommunications network equipment',
      codes: { hs: '8517' },
      domesticProduction: 5_000_000,
      imports: 320_000_000,
      exports: 0,
      year: SEED_YEAR,
      provenance: 'seed-estimate',
      source: SEED_MARKET_SOURCE,
    },
    // The honest case. A large import bill that is not an opportunity: no
    // local inputs, no fab capability, no scale. Must screen out.
    feasibility: {
      localInputs: 0.05,
      technologyAccessibility: 0.1,
      existingSkills: 0.15,
      achievableScale: 0.1,
      strategicValue: 0.7,
    },
    procurement: { awardedUsd: 210_000_000, openUsd: 70_000_000 },
    diraCriteria: {
      jobCreation: 25,
      valueAddition: 40,
      sectorLinkages: 55,
      regionalAdvantage: 20,
      strategicImportance: 70,
    },
  },
  {
    productId: 'software-services',
    stage: 'upcoming',
    balance: {
      productId: 'software-services',
      productName: 'Software and IT services',
      codes: { cpc: '83140' },
      domesticProduction: 95_000_000,
      // Services have no HS line; the import figure here is the offshore spend
      // recorded in procurement, not a customs statistic.
      imports: 85_000_000,
      exports: 12_000_000,
      year: SEED_YEAR,
      provenance: 'seed-estimate',
      source: SEED_MARKET_SOURCE,
    },
    feasibility: {
      localInputs: 0.9,
      technologyAccessibility: 0.75,
      existingSkills: 0.55,
      achievableScale: 0.7,
      strategicValue: 0.9,
    },
    procurement: { awardedUsd: 70_000_000, openUsd: 45_000_000 },
    diraCriteria: {
      jobCreation: 75,
      valueAddition: 90,
      sectorLinkages: 70,
      regionalAdvantage: 60,
      strategicImportance: 92,
    },
  },
];
