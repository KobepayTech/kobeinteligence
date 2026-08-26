/**
 * Types for the DiraOS execution structure: the government axis (who is
 * accountable) crossed with the geographic axis (where delivery happens).
 *
 * A national KPI dashboard tells you a target is off track. It cannot tell you
 * *whose* target it is or *where* it is failing. These two axes are what turn
 * monitoring into execution:
 *
 *     DIRA 2050 → Goal → Target/KPI
 *                          │
 *                ┌─────────┴─────────┐
 *           Institution           Region
 *                │                   │
 *           Dept/Agency          District/LGA
 *                │                   │
 *                └─────────┬─────────┘
 *                       Project
 *                          │
 *                    Monthly result
 */

import type { Provenance } from '@/types/dira';

/**
 * Categories the Government Portal uses to classify MDAs. Counts by category
 * are the structural fact DiraOS encodes; individual entries are populated
 * incrementally.
 */
export type InstitutionType =
  | 'ministry'
  | 'independent-department'
  | 'authority'
  | 'agency'
  | 'board'
  | 'council'
  | 'commission'
  | 'company'
  | 'public-corporation'
  | 'institution'
  | 'fund';

/** Which government tier an institution sits at. */
export type GovernmentTier = 'national' | 'regional' | 'local';

/** A ministry, department or agency. */
export interface Institution {
  id: string;
  name: string;
  /** Kiswahili name — Tanzanian institutions are commonly known by these. */
  nameSw: string;
  type: InstitutionType;
  tier: GovernmentTier;
  /** Parent institution, for agencies under a ministry. */
  parentId?: string;
  /**
   * False when the name and classification still need checking against the
   * Government Portal. DiraOS never presents an unverified entry as canonical.
   */
  verified: boolean;
}

/**
 * How an institution relates to a Dira 2050 target.
 *
 * Many-to-many on purpose: a solar irrigation programme is led by Agriculture,
 * contributed to by Energy and Water, and implemented by regional government.
 * Forcing one owner per target is what makes accountability frameworks
 * unusable in practice.
 */
export type ResponsibilityRole =
  /** Accountable for the target being met. */
  | 'lead'
  /** Delivers the projects on the ground. */
  | 'implementer'
  /** Materially affects the target without owning it. */
  | 'contributor'
  /** Produces the statistics the target is measured by. */
  | 'data-provider'
  /** Audits or supervises delivery. */
  | 'oversight';

/** A link between an institution, a target, and optionally a region. */
export interface ResponsibilityLink {
  institutionId: string;
  /** Dira 2050 target id. */
  targetId: string;
  role: ResponsibilityRole;
  /** Scopes the responsibility to one region; omitted means national. */
  regionId?: string;
  /** Where this assignment came from. */
  provenance: Provenance;
}

/** Which union a region belongs to — the two have separate statistics. */
export type RegionJurisdiction = 'mainland' | 'zanzibar';

/** A local government authority (council) within a region. */
export interface LocalGovernmentAuthority {
  id: string;
  name: string;
  regionId: string;
  /** Council type as used in Tanzanian local government. */
  category: 'city' | 'municipal' | 'town' | 'district';
}

/** Lifecycle stage of a market opportunity, from agreement to delivery. */
export type OpportunityStage =
  /** A country or project agreement exists. */
  | 'negotiated'
  /** Funding is secured. */
  | 'financed'
  /** A procurement plan has been published. */
  | 'planned'
  /** A tender is expected but not yet open. */
  | 'upcoming'
  /** Businesses can bid now. */
  | 'open'
  /** A winner has been selected. */
  | 'awarded'
  /** Delivery is under way. */
  | 'implementing';

/** Ordered lifecycle, earliest first. Used for sorting and progress display. */
export const OPPORTUNITY_STAGES: readonly OpportunityStage[] = [
  'negotiated',
  'financed',
  'planned',
  'upcoming',
  'open',
  'awarded',
  'implementing',
];

/**
 * Stages at which a business can still position itself before bidding opens.
 * The commercially valuable window, and the reason the lifecycle is modelled
 * at all rather than only listing open tenders.
 */
export const PRE_TENDER_STAGES: readonly OpportunityStage[] = [
  'negotiated',
  'financed',
  'planned',
  'upcoming',
];
