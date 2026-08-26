/**
 * DiraOS data connector registry.
 *
 * The opportunity engine is only as good as what feeds it, and no single source
 * carries what it needs: procurement demand, trade flows, agricultural
 * production, donor pipelines and domestic structural statistics all live in
 * different systems with different licences, cadences and access rules.
 *
 * This module declares those sources as data rather than scattering fetch calls
 * across the codebase, and defines the normalised shapes each must produce. The
 * point is that a connector is a *contract*: whoever implements the NeST feed
 * must hand back {@link ProcurementRecord}s, and the engine neither knows nor
 * cares how they got them.
 *
 * ## What this module does and does not do
 *
 * It defines the registry, the normalised record shapes, and the normalisers
 * that convert each source's native format into them. Those normalisers are
 * pure functions and are fully tested against fixtures.
 *
 * It does **not** perform live fetches. Every source here needs credentials,
 * rate-limit handling and a scheduled ingestion job — that belongs in the API
 * layer and a cron, not in browser-side code. {@link ConnectorStatus} tracks
 * how far each source has actually got, so the UI can report a market gap built
 * on two connected sources as exactly that.
 */

import type { Provenance } from '@/types/dira';
import type { OpportunityStage } from '@/types/dira-structure';

/** How far a connector has been taken. */
export type ConnectorStatus =
  /** Declared here; no ingestion written yet. */
  | 'declared'
  /** Normaliser implemented and tested; ingestion job not yet scheduled. */
  | 'normaliser-ready'
  /** Ingesting on a schedule into the DiraOS store. */
  | 'live';

/** What a source contributes to the opportunity picture. */
export type ConnectorDomain = 'procurement' | 'trade' | 'production' | 'development-finance' | 'structural';

export interface DataConnector {
  id: string;
  name: string;
  domain: ConnectorDomain;
  /** Publisher's documentation or portal. */
  homepage: string;
  /** How often the upstream data changes. */
  cadence: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';
  /** Whether an API key or registration is needed. */
  requiresCredentials: boolean;
  status: ConnectorStatus;
  /** What the opportunity engine gets from it, and why it is worth wiring. */
  contribution: string;
}

/**
 * The sources DiraOS draws on, in the order they are worth connecting.
 *
 * NeST first because it is the only one that reveals *budgeted, not yet
 * awarded* domestic demand — the single most actionable thing a Tanzanian
 * business can be told. Comtrade second because import substitution needs
 * trade lines. The rest deepen the picture.
 */
export const DATA_CONNECTORS: DataConnector[] = [
  {
    id: 'nest',
    name: 'NeST — National e-Procurement System of Tanzania',
    domain: 'procurement',
    homepage: 'https://nest.go.tz',
    cadence: 'daily',
    requiresCredentials: false,
    status: 'normaliser-ready',
    contribution:
      'OCDS-compliant plans, tenders, awards and contracts. The only source of budgeted-but-unawarded domestic demand, and the basis for supplier market share.',
  },
  {
    id: 'comtrade',
    name: 'UN Comtrade',
    domain: 'trade',
    homepage: 'https://comtradeplus.un.org',
    cadence: 'monthly',
    requiresCredentials: true,
    status: 'normaliser-ready',
    contribution:
      'Imports and exports by HS code and partner. Supplies the import side of the demand identity and every partner market on the export side.',
  },
  {
    id: 'faostat',
    name: 'FAOSTAT',
    domain: 'production',
    homepage: 'https://www.fao.org/faostat',
    cadence: 'annual',
    requiresCredentials: false,
    status: 'declared',
    contribution:
      'Agricultural production, utilisation and trade. Carries the production side for the food-production target where NBS series are not yet wired.',
  },
  {
    id: 'nbs',
    name: 'National Bureau of Statistics — Supply and Use Tables',
    domain: 'structural',
    homepage: 'https://www.nbs.go.tz',
    cadence: 'annual',
    requiresCredentials: false,
    status: 'declared',
    contribution:
      'Domestic production, intermediate use, final consumption and trade margins. The authoritative domestic-supply side of every market gap.',
  },
  {
    id: 'iati',
    name: 'IATI Datastore',
    domain: 'development-finance',
    homepage: 'https://iatistandard.org',
    cadence: 'daily',
    requiresCredentials: true,
    status: 'declared',
    contribution:
      'Donor activities, budgets and transactions by recipient country and sector. Surfaces financed pipelines before they become tenders.',
  },
  {
    id: 'worldbank-procurement',
    name: 'World Bank procurement notices',
    domain: 'development-finance',
    homepage: 'https://finances.worldbank.org',
    cadence: 'daily',
    requiresCredentials: false,
    status: 'declared',
    contribution:
      'Procurement notices on Bank-financed projects, in Tanzania and in markets open to Tanzanian firms.',
  },
];

/** Look up a connector. */
export function getConnector(id: string): DataConnector | undefined {
  return DATA_CONNECTORS.find(connector => connector.id === id);
}

/** Connectors that actually feed the engine today. */
export function liveConnectors(): DataConnector[] {
  return DATA_CONNECTORS.filter(connector => connector.status === 'live');
}

/**
 * How much of the intended data foundation is in place.
 *
 * Surfaced in the UI beside any market gap: an opportunity computed from two
 * of six sources is a different claim from one computed from all six.
 */
export function connectorReadiness(): { live: number; normaliserReady: number; declared: number; total: number } {
  const count = (status: ConnectorStatus) => DATA_CONNECTORS.filter(c => c.status === status).length;
  return {
    live: count('live'),
    normaliserReady: count('normaliser-ready'),
    declared: count('declared'),
    total: DATA_CONNECTORS.length,
  };
}

// ---------------------------------------------------------------- normalised

/** A procurement record, normalised from OCDS. */
export interface ProcurementRecord {
  /** OCDS ocid. */
  id: string;
  title: string;
  /** Buying institution, as published. */
  buyer: string;
  /** DiraOS institution id, where the buyer could be resolved. */
  institutionId?: string;
  /** Value in the published currency. */
  value: number;
  currency: string;
  /** Lifecycle stage this record represents. */
  stage: OpportunityStage;
  /** ISO date of the record. */
  date: string;
  /** Winning supplier, for awards and contracts. */
  supplier?: string;
  /** Procurement classification, where published. */
  unspsc?: string;
  provenance: Provenance;
}

/** A trade flow, normalised from Comtrade. */
export interface TradeRecord {
  /** HS code as reported. */
  hs: string;
  /** Reporting economy, ISO code. */
  reporter: string;
  /** Partner economy, ISO code. */
  partner: string;
  flow: 'import' | 'export';
  valueUsd: number;
  year: number;
  provenance: Provenance;
}

/** OCDS release, in the shape the API returns it. Fields are all optional. */
export interface OcdsRelease {
  ocid?: string;
  date?: string;
  tag?: string[];
  buyer?: { name?: string };
  tender?: {
    title?: string;
    status?: string;
    value?: { amount?: number; currency?: string };
    items?: Array<{ classification?: { scheme?: string; id?: string } }>;
  };
  awards?: Array<{
    date?: string;
    value?: { amount?: number; currency?: string };
    suppliers?: Array<{ name?: string }>;
  }>;
}

/**
 * Map an OCDS release tag to a DiraOS lifecycle stage.
 *
 * OCDS tags describe what a release *is*; the lifecycle describes where an
 * opportunity *stands*. A contract release means work is under way, which for a
 * business watching the market is a closed door, not an open one.
 */
export function stageFromOcdsTag(tags: string[] | undefined, tenderStatus?: string): OpportunityStage {
  const set = new Set(tags ?? []);
  if (set.has('contract') || set.has('implementation')) return 'implementing';
  if (set.has('award')) return 'awarded';
  if (set.has('tender')) return tenderStatus === 'planned' ? 'upcoming' : 'open';
  if (set.has('planning')) return 'planned';
  return 'planned';
}

/**
 * Normalise an OCDS release into a procurement record.
 *
 * Returns null rather than a half-populated record when the release carries no
 * usable value or identifier: a record with no value silently contributes zero
 * to a market and makes the gap look smaller than it is, which is worse than
 * being absent and counted as missing coverage.
 */
export function normaliseOcdsRelease(
  release: OcdsRelease,
  resolveInstitution?: (buyerName: string) => string | undefined,
): ProcurementRecord | null {
  const ocid = release.ocid?.trim();
  if (!ocid) return null;

  const award = release.awards?.[0];
  const amount = award?.value?.amount ?? release.tender?.value?.amount;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return null;

  const buyer = release.buyer?.name?.trim() ?? '';
  const supplier = award?.suppliers?.[0]?.name?.trim();
  const unspsc = release.tender?.items?.find(
    item => item.classification?.scheme?.toUpperCase() === 'UNSPSC',
  )?.classification?.id;
  const institutionId = buyer && resolveInstitution ? resolveInstitution(buyer) : undefined;

  return {
    id: ocid,
    title: release.tender?.title?.trim() ?? ocid,
    buyer,
    ...(institutionId !== undefined ? { institutionId } : {}),
    value: amount,
    currency: award?.value?.currency ?? release.tender?.value?.currency ?? 'TZS',
    stage: stageFromOcdsTag(release.tag, release.tender?.status),
    date: award?.date ?? release.date ?? '',
    ...(supplier !== undefined && supplier.length > 0 ? { supplier } : {}),
    ...(unspsc !== undefined ? { unspsc } : {}),
    provenance: 'official',
  };
}

/** A Comtrade row, in the shape the API returns it. */
export interface ComtradeRow {
  cmdCode?: string;
  reporterISO?: string;
  partnerISO?: string;
  flowCode?: string;
  primaryValue?: number;
  refYear?: number;
}

/**
 * Normalise a Comtrade row into a trade record.
 *
 * Comtrade reports a "World" partner alongside individual partners; summing
 * across all rows without excluding it double-counts every flow. That exclusion
 * belongs here rather than in each caller.
 */
export function normaliseComtradeRow(row: ComtradeRow): TradeRecord | null {
  const hs = row.cmdCode?.trim();
  const value = row.primaryValue;
  if (!hs || typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;

  const flowCode = (row.flowCode ?? '').toUpperCase();
  const flow = flowCode === 'M' ? 'import' : flowCode === 'X' ? 'export' : null;
  if (!flow) return null;

  const partner = row.partnerISO?.trim() ?? '';
  if (partner === '' || partner.toUpperCase() === 'W00' || partner.toUpperCase() === 'WLD') return null;

  return {
    hs,
    reporter: row.reporterISO?.trim() ?? '',
    partner,
    flow,
    valueUsd: value,
    year: row.refYear ?? 0,
    provenance: 'official',
  };
}

/**
 * Aggregate normalised trade records into the import and export totals the
 * market-gap identity needs.
 */
export function aggregateTrade(records: TradeRecord[]): { imports: number; exports: number } {
  return records.reduce(
    (totals, record) => {
      if (record.flow === 'import') totals.imports += record.valueUsd;
      else totals.exports += record.valueUsd;
      return totals;
    },
    { imports: 0, exports: 0 },
  );
}

/**
 * Aggregate procurement records into a position for the market-gap engine.
 *
 * Awarded and open are kept apart because they answer different questions:
 * awarded says who holds the market, open says what can still be won.
 */
export function aggregateProcurement(records: ProcurementRecord[]): {
  awardedUsd: number;
  openUsd: number;
  supplierShares: Array<{ supplier: string; awardedUsd: number }>;
} {
  const suppliers = new Map<string, number>();
  let awardedUsd = 0;
  let openUsd = 0;

  for (const record of records) {
    if (record.stage === 'awarded' || record.stage === 'implementing') {
      awardedUsd += record.value;
      if (record.supplier) suppliers.set(record.supplier, (suppliers.get(record.supplier) ?? 0) + record.value);
    } else {
      openUsd += record.value;
    }
  }

  return {
    awardedUsd,
    openUsd,
    supplierShares: [...suppliers.entries()]
      .map(([supplier, value]) => ({ supplier, awardedUsd: value }))
      .sort((a, b) => b.awardedUsd - a.awardedUsd),
  };
}
