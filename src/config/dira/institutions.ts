/**
 * The government axis: Tanzania's MDAs and their responsibility for Dira 2050
 * targets.
 *
 * ## What is authoritative here and what is not
 *
 * The Government Portal reports **325 MDAs**, broken down by category. Those
 * category counts are recorded in {@link MDA_CENSUS} and are the structural
 * fact DiraOS works from — the register knows how much of the state it has
 * loaded, and {@link censusCoverage} reports the shortfall honestly rather than
 * letting a partial register look complete.
 *
 * Individual institutions are populated incrementally. Every entry carries
 * `verified`, and entries that still need checking against the Government
 * Portal are marked `verified: false`. A DiraOS screen must never present an
 * unverified institution as canonical.
 *
 * Responsibility links are the point of this file. A target with no named lead
 * is a target nobody is accountable for, which is the failure mode this axis
 * exists to prevent.
 */

import type {
  Institution,
  InstitutionType,
  ResponsibilityLink,
  ResponsibilityRole,
} from '@/types/dira-structure';

/**
 * MDA counts by category as published on the Government Portal.
 *
 * Used to measure how much of the state DiraOS has actually loaded. Update
 * this when the Portal's own totals change, not when this file grows.
 */
export const MDA_CENSUS: Record<InstitutionType, number> = {
  ministry: 27,
  'independent-department': 47,
  authority: 56,
  agency: 33,
  board: 39,
  council: 23,
  commission: 24,
  company: 9,
  'public-corporation': 21,
  institution: 34,
  fund: 12,
};

/** Total MDAs the Government Portal reports. */
export const MDA_TOTAL = Object.values(MDA_CENSUS).reduce((sum, count) => sum + count, 0);

/**
 * Institutions loaded so far.
 *
 * Seeded with the ministries and delivery agencies that own the quantified
 * Dira 2050 targets, since those are the ones the engines need in order to
 * attribute a gap to someone. Names are marked unverified pending a pass over
 * the Government Portal register — ministry naming in Tanzania changes with
 * each cabinet reorganisation, so these must be confirmed rather than assumed.
 */
export const INSTITUTIONS: Institution[] = [
  {
    id: 'moa',
    name: 'Ministry of Agriculture',
    nameSw: 'Wizara ya Kilimo',
    type: 'ministry',
    tier: 'national',
    verified: false,
  },
  {
    id: 'moe',
    name: 'Ministry of Energy',
    nameSw: 'Wizara ya Nishati',
    type: 'ministry',
    tier: 'national',
    verified: false,
  },
  {
    id: 'mow',
    name: 'Ministry of Water',
    nameSw: 'Wizara ya Maji',
    type: 'ministry',
    tier: 'national',
    verified: false,
  },
  {
    id: 'mofp',
    name: 'Ministry of Finance and Planning',
    nameSw: 'Wizara ya Fedha na Mipango',
    type: 'ministry',
    tier: 'national',
    verified: false,
  },
  {
    id: 'moh',
    name: 'Ministry of Health',
    nameSw: 'Wizara ya Afya',
    type: 'ministry',
    tier: 'national',
    verified: false,
  },
  {
    id: 'moest',
    name: 'Ministry of Education, Science and Technology',
    nameSw: 'Wizara ya Elimu, Sayansi na Teknolojia',
    type: 'ministry',
    tier: 'national',
    verified: false,
  },
  {
    id: 'moict',
    name: 'Ministry of Information, Communication and Information Technology',
    nameSw: 'Wizara ya Habari, Mawasiliano na Teknolojia ya Habari',
    type: 'ministry',
    tier: 'national',
    verified: false,
  },
  {
    id: 'mowt',
    name: 'Ministry of Works and Transport',
    nameSw: 'Wizara ya Ujenzi na Uchukuzi',
    type: 'ministry',
    tier: 'national',
    verified: false,
  },
  {
    id: 'moit',
    name: 'Ministry of Industry and Trade',
    nameSw: 'Wizara ya Viwanda na Biashara',
    type: 'ministry',
    tier: 'national',
    verified: false,
  },
  {
    id: 'polrag',
    name: "President's Office — Regional Administration and Local Government",
    nameSw: 'Ofisi ya Rais — Tawala za Mikoa na Serikali za Mitaa',
    type: 'ministry',
    tier: 'national',
    verified: false,
  },
  // Delivery agencies and authorities under the ministries above.
  {
    id: 'tanesco',
    name: 'Tanzania Electric Supply Company',
    nameSw: 'Shirika la Umeme Tanzania',
    type: 'company',
    tier: 'national',
    parentId: 'moe',
    verified: false,
  },
  {
    id: 'rea',
    name: 'Rural Energy Agency',
    nameSw: 'Wakala wa Nishati Vijijini',
    type: 'agency',
    tier: 'national',
    parentId: 'moe',
    verified: false,
  },
  {
    id: 'ewura',
    name: 'Energy and Water Utilities Regulatory Authority',
    nameSw: 'Mamlaka ya Udhibiti wa Huduma za Nishati na Maji',
    type: 'authority',
    tier: 'national',
    parentId: 'moe',
    verified: false,
  },
  {
    id: 'nbs',
    name: 'National Bureau of Statistics',
    nameSw: 'Ofisi ya Taifa ya Takwimu',
    type: 'agency',
    tier: 'national',
    parentId: 'mofp',
    verified: false,
  },
  {
    id: 'tra',
    name: 'Tanzania Revenue Authority',
    nameSw: 'Mamlaka ya Mapato Tanzania',
    type: 'authority',
    tier: 'national',
    parentId: 'mofp',
    verified: false,
  },
  {
    id: 'tcra',
    name: 'Tanzania Communications Regulatory Authority',
    nameSw: 'Mamlaka ya Mawasiliano Tanzania',
    type: 'authority',
    tier: 'national',
    parentId: 'moict',
    verified: false,
  },
  {
    id: 'ega',
    name: 'e-Government Authority',
    nameSw: 'Mamlaka ya Serikali Mtandao',
    type: 'authority',
    tier: 'national',
    parentId: 'moict',
    verified: false,
  },
  {
    id: 'tcu',
    name: 'Tanzania Commission for Universities',
    nameSw: 'Tume ya Vyuo Vikuu Tanzania',
    type: 'commission',
    tier: 'national',
    parentId: 'moest',
    verified: false,
  },
  {
    id: 'nest',
    name: 'National e-Procurement System of Tanzania',
    nameSw: 'Mfumo wa Kitaifa wa Ununuzi wa Kielektroniki',
    type: 'agency',
    tier: 'national',
    parentId: 'mofp',
    verified: false,
  },
  {
    id: 'ocgs',
    name: 'Office of the Chief Government Statistician, Zanzibar',
    nameSw: 'Ofisi ya Mtakwimu Mkuu wa Serikali, Zanzibar',
    type: 'independent-department',
    tier: 'national',
    verified: false,
  },
];

/**
 * Who is responsible for what.
 *
 * These assignments are `seed-estimate`: they are DiraOS's reading of which
 * institution plausibly owns each target, not a published accountability
 * matrix. They must be ratified by the Planning Commission before any DiraOS
 * screen names an institution as accountable for a national target.
 */
export const RESPONSIBILITY_LINKS: ResponsibilityLink[] = [
  { institutionId: 'moe', targetId: 'electricity-per-capita', role: 'lead', provenance: 'seed-estimate' },
  { institutionId: 'tanesco', targetId: 'electricity-per-capita', role: 'implementer', provenance: 'seed-estimate' },
  { institutionId: 'rea', targetId: 'electricity-per-capita', role: 'implementer', provenance: 'seed-estimate' },
  { institutionId: 'ewura', targetId: 'electricity-per-capita', role: 'oversight', provenance: 'seed-estimate' },

  { institutionId: 'moa', targetId: 'food-production', role: 'lead', provenance: 'seed-estimate' },
  { institutionId: 'polrag', targetId: 'food-production', role: 'implementer', provenance: 'seed-estimate' },
  { institutionId: 'mow', targetId: 'food-production', role: 'contributor', provenance: 'seed-estimate' },
  { institutionId: 'moit', targetId: 'food-production', role: 'contributor', provenance: 'seed-estimate' },

  { institutionId: 'mofp', targetId: 'gdp-total', role: 'lead', provenance: 'seed-estimate' },
  { institutionId: 'nbs', targetId: 'gdp-total', role: 'data-provider', provenance: 'seed-estimate' },
  { institutionId: 'moit', targetId: 'gdp-total', role: 'contributor', provenance: 'seed-estimate' },
  { institutionId: 'tra', targetId: 'gdp-total', role: 'data-provider', provenance: 'seed-estimate' },

  { institutionId: 'mofp', targetId: 'gdp-per-capita', role: 'lead', provenance: 'seed-estimate' },
  { institutionId: 'nbs', targetId: 'gdp-per-capita', role: 'data-provider', provenance: 'seed-estimate' },

  { institutionId: 'mofp', targetId: 'extreme-poverty', role: 'lead', provenance: 'seed-estimate' },
  { institutionId: 'polrag', targetId: 'extreme-poverty', role: 'implementer', provenance: 'seed-estimate' },
  { institutionId: 'nbs', targetId: 'extreme-poverty', role: 'data-provider', provenance: 'seed-estimate' },

  { institutionId: 'moh', targetId: 'life-expectancy', role: 'lead', provenance: 'seed-estimate' },
  { institutionId: 'polrag', targetId: 'life-expectancy', role: 'implementer', provenance: 'seed-estimate' },
  { institutionId: 'mow', targetId: 'life-expectancy', role: 'contributor', provenance: 'seed-estimate' },

  { institutionId: 'moest', targetId: 'higher-education', role: 'lead', provenance: 'seed-estimate' },
  { institutionId: 'tcu', targetId: 'higher-education', role: 'implementer', provenance: 'seed-estimate' },

  { institutionId: 'moit', targetId: 'formal-employment', role: 'lead', provenance: 'seed-estimate' },
  { institutionId: 'mofp', targetId: 'formal-employment', role: 'contributor', provenance: 'seed-estimate' },
  { institutionId: 'nbs', targetId: 'formal-employment', role: 'data-provider', provenance: 'seed-estimate' },

  { institutionId: 'moict', targetId: 'ict-usage', role: 'lead', provenance: 'seed-estimate' },
  { institutionId: 'tcra', targetId: 'ict-usage', role: 'data-provider', provenance: 'seed-estimate' },

  { institutionId: 'moict', targetId: 'digital-government', role: 'lead', provenance: 'seed-estimate' },
  { institutionId: 'ega', targetId: 'digital-government', role: 'implementer', provenance: 'seed-estimate' },
];

/** Look up an institution. */
export function getInstitution(id: string): Institution | undefined {
  return INSTITUTIONS.find(institution => institution.id === id);
}

/** Institutions of a given category. */
export function getInstitutionsByType(type: InstitutionType): Institution[] {
  return INSTITUTIONS.filter(institution => institution.type === type);
}

/** Institutions reporting to a parent. */
export function getChildInstitutions(parentId: string): Institution[] {
  return INSTITUTIONS.filter(institution => institution.parentId === parentId);
}

/** Every responsibility an institution holds. */
export function getInstitutionResponsibilities(institutionId: string): ResponsibilityLink[] {
  return RESPONSIBILITY_LINKS.filter(link => link.institutionId === institutionId);
}

/** Every institution responsible for a target, optionally scoped to a region. */
export function getTargetResponsibilities(targetId: string, regionId?: string): ResponsibilityLink[] {
  return RESPONSIBILITY_LINKS.filter(
    link =>
      link.targetId === targetId &&
      (regionId === undefined || link.regionId === undefined || link.regionId === regionId),
  );
}

/**
 * The institution accountable for a target.
 *
 * Returns the single `lead`, or undefined when none is assigned — which is
 * itself the finding worth surfacing.
 */
export function getTargetLead(targetId: string): Institution | undefined {
  const lead = RESPONSIBILITY_LINKS.find(link => link.targetId === targetId && link.role === 'lead');
  return lead ? getInstitution(lead.institutionId) : undefined;
}

/** Targets with no accountable institution. */
export function targetsWithoutLead(targetIds: string[]): string[] {
  return targetIds.filter(targetId => getTargetLead(targetId) === undefined);
}

export interface CensusCoverage {
  type: InstitutionType;
  /** How many the Government Portal reports. */
  expected: number;
  /** How many DiraOS has loaded. */
  loaded: number;
  /** How many are name-verified against the Portal. */
  verified: number;
}

/**
 * How much of the state DiraOS actually holds.
 *
 * Surfaced in the UI so a register covering 6% of government cannot be mistaken
 * for a complete one.
 */
export function censusCoverage(): CensusCoverage[] {
  return (Object.keys(MDA_CENSUS) as InstitutionType[]).map(type => {
    const loaded = getInstitutionsByType(type);
    return {
      type,
      expected: MDA_CENSUS[type],
      loaded: loaded.length,
      verified: loaded.filter(institution => institution.verified).length,
    };
  });
}

/** Share of the reported MDA total that DiraOS has loaded, 0..1. */
export function censusCompleteness(): number {
  return MDA_TOTAL > 0 ? INSTITUTIONS.length / MDA_TOTAL : 0;
}

/** Human label for a responsibility role. */
export const ROLE_LABEL: Record<ResponsibilityRole, string> = {
  lead: 'Lead',
  implementer: 'Implementer',
  contributor: 'Contributor',
  'data-provider': 'Data provider',
  oversight: 'Oversight',
};
