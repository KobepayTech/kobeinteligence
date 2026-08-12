/**
 * Dira 2050 encoded as machine-readable structure.
 *
 * Source: Tanzania National Development Vision 2050 (Dira ya Taifa ya Maendeleo
 * 2050), National Planning Commission, 2025.
 *
 * ## Data honesty
 *
 * Two very different kinds of number live in this file:
 *
 * - **Targets and structure** (`provenance: 'dira-2050'`) come from the Vision
 *   document itself. These are authoritative.
 * - **Baselines** (`provenance: 'seed-estimate'`) are approximate starting
 *   values carried so the engines can run before official series are wired in.
 *   They are NOT official statistics and must be replaced with NBS/BoT/MoFP
 *   releases before any DiraOS output is published or used for decisions.
 *
 * `npm run dira:verify` (scripts/dira-verify-baselines.mjs) lists every value
 * still on a seed estimate.
 */

import type {
  DiraGoal,
  DiraTarget,
  StrategicDriver,
  TransformationSector,
} from '@/services/dira/types';

/** Date the required trajectories are drawn from. */
export const DIRA_BASELINE_DATE = '2025-12-31';
/** The Vision horizon. */
export const DIRA_TARGET_DATE = '2050-12-31';

/**
 * National goals.
 *
 * Dira 2050 states four national goals. The exact official wording still needs
 * transcribing from the source PDF, so these carry
 * `officialWordingVerified: false` and act as working groupings for the targets
 * below rather than as quotations from the document.
 */
export const DIRA_GOALS: DiraGoal[] = [
  {
    id: 'goal-economy',
    label: 'A strong, competitive and inclusive economy',
    labelSw: 'Uchumi imara, shindani na jumuishi',
    officialWordingVerified: false,
  },
  {
    id: 'goal-people',
    label: 'High quality of life and human development',
    labelSw: 'Maisha bora na maendeleo ya watu',
    officialWordingVerified: false,
  },
  {
    id: 'goal-infrastructure',
    label: 'Modern infrastructure and digital transformation',
    labelSw: 'Miundombinu ya kisasa na mageuzi ya kidijitali',
    officialWordingVerified: false,
  },
  {
    id: 'goal-governance',
    label: 'Good governance and effective institutions',
    labelSw: 'Utawala bora na taasisi imara',
    officialWordingVerified: false,
  },
];

/**
 * The five strategic drivers (accelerators) of national transformation named in
 * Dira 2050. These are the levers most DiraOS simulations pull.
 */
export const DIRA_STRATEGIC_DRIVERS: StrategicDriver[] = [
  {
    id: 'driver-transport',
    label: 'Integrated transport infrastructure',
    labelSw: 'Miundombinu jumuishi ya usafirishaji',
    primaryNode: 'transport.freight_capacity',
    citation: 'Dira 2050 — strategic drivers',
  },
  {
    id: 'driver-energy',
    label: 'Energy',
    labelSw: 'Nishati',
    primaryNode: 'energy.generation',
    citation: 'Dira 2050 — strategic drivers',
  },
  {
    id: 'driver-science-tech',
    label: 'Science and technology',
    labelSw: 'Sayansi na teknolojia',
    primaryNode: 'rnd.intensity',
    citation: 'Dira 2050 — strategic drivers',
  },
  {
    id: 'driver-rnd',
    label: 'Research and development',
    labelSw: 'Utafiti na maendeleo',
    primaryNode: 'rnd.intensity',
    citation: 'Dira 2050 — strategic drivers',
  },
  {
    id: 'driver-digital',
    label: 'Digital transformation',
    labelSw: 'Mageuzi ya kidijitali',
    primaryNode: 'digital.adoption',
    citation: 'Dira 2050 — strategic drivers',
  },
];

/**
 * Transformation sectors identified in Dira 2050.
 *
 * `gdpShare` values are seed estimates used to weight sector shocks into
 * aggregate GDP. Replace with national accounts before publishing results.
 */
export const DIRA_SECTORS: TransformationSector[] = [
  {
    id: 'sector-agriculture',
    label: 'Agriculture',
    labelSw: 'Kilimo',
    primaryNode: 'agriculture.output',
    gdpShare: 0.26,
    gdpShareProvenance: 'seed-estimate',
    citation: 'Dira 2050 — transformation sectors',
  },
  {
    id: 'sector-tourism',
    label: 'Tourism',
    labelSw: 'Utalii',
    primaryNode: 'tourism.output',
    gdpShare: 0.11,
    gdpShareProvenance: 'seed-estimate',
    citation: 'Dira 2050 — transformation sectors',
  },
  {
    id: 'sector-manufacturing',
    label: 'Manufacturing',
    labelSw: 'Viwanda',
    primaryNode: 'manufacturing.output',
    gdpShare: 0.08,
    gdpShareProvenance: 'seed-estimate',
    citation: 'Dira 2050 — transformation sectors',
  },
  {
    id: 'sector-construction',
    label: 'Construction and real estate',
    labelSw: 'Ujenzi na majengo',
    primaryNode: 'construction.output',
    gdpShare: 0.13,
    gdpShareProvenance: 'seed-estimate',
    citation: 'Dira 2050 — transformation sectors',
  },
  {
    id: 'sector-mining',
    label: 'Mining',
    labelSw: 'Madini',
    primaryNode: 'mining.output',
    gdpShare: 0.09,
    gdpShareProvenance: 'seed-estimate',
    citation: 'Dira 2050 — transformation sectors',
  },
  {
    id: 'sector-blue-economy',
    label: 'Blue economy',
    labelSw: 'Uchumi wa buluu',
    primaryNode: 'blue_economy.output',
    gdpShare: 0.03,
    gdpShareProvenance: 'seed-estimate',
    citation: 'Dira 2050 — transformation sectors',
  },
  {
    id: 'sector-creative',
    label: 'Sports and creative industries',
    labelSw: 'Michezo na sanaa',
    primaryNode: 'creative.output',
    gdpShare: 0.02,
    gdpShareProvenance: 'seed-estimate',
    citation: 'Dira 2050 — transformation sectors',
  },
  {
    id: 'sector-financial',
    label: 'Financial services',
    labelSw: 'Huduma za kifedha',
    primaryNode: 'finance.credit',
    gdpShare: 0.05,
    gdpShareProvenance: 'seed-estimate',
    citation: 'Dira 2050 — transformation sectors',
  },
  {
    id: 'sector-services',
    label: 'Services',
    labelSw: 'Huduma',
    primaryNode: 'services.output',
    gdpShare: 0.23,
    gdpShareProvenance: 'seed-estimate',
    citation: 'Dira 2050 — transformation sectors',
  },
];

/**
 * The quantified Dira 2050 targets.
 *
 * `targetValue` / `targetDate` are from the Vision. `baseline` values are seed
 * estimates pending official data integration — see the module header.
 */
export const DIRA_TARGETS: DiraTarget[] = [
  {
    id: 'gdp-total',
    goalId: 'goal-economy',
    label: 'National economy size',
    labelSw: 'Ukubwa wa uchumi wa taifa',
    unit: 'USD',
    direction: 'increase',
    growth: 'compound',
    baseline: {
      value: 85_000_000_000,
      asOf: DIRA_BASELINE_DATE,
      provenance: 'seed-estimate',
      source: 'Placeholder — replace with NBS national accounts',
    },
    targetValue: 1_000_000_000_000,
    targetDate: DIRA_TARGET_DATE,
    driverNodes: ['gdp.total'],
    nowcastProxies: [
      { id: 'tax-collections', label: 'Tax collections', weight: 0.3, elasticity: 0.8, publicationLagDays: 30 },
      { id: 'electricity-consumption', label: 'Electricity consumption', weight: 0.2, elasticity: 0.6, publicationLagDays: 45 },
      { id: 'port-throughput', label: 'Port throughput', weight: 0.15, elasticity: 0.5, publicationLagDays: 30 },
      { id: 'imports', label: 'Merchandise imports', weight: 0.15, elasticity: 0.7, publicationLagDays: 45 },
      { id: 'mobile-transactions', label: 'Mobile money transactions', weight: 0.12, elasticity: 0.5, publicationLagDays: 30 },
      { id: 'business-registrations', label: 'Business registrations', weight: 0.08, elasticity: 0.4, publicationLagDays: 30 },
    ],
    citation: 'Dira 2050 — USD 1 trillion economy by 2050',
  },
  {
    id: 'gdp-per-capita',
    goalId: 'goal-economy',
    label: 'GDP per person',
    labelSw: 'Pato la taifa kwa kila mtu',
    unit: 'USD per person',
    direction: 'increase',
    growth: 'compound',
    baseline: {
      value: 1_300,
      asOf: DIRA_BASELINE_DATE,
      provenance: 'seed-estimate',
      source: 'Placeholder — replace with NBS national accounts',
    },
    targetValue: 7_000,
    targetDate: DIRA_TARGET_DATE,
    driverNodes: ['gdp.per_capita'],
    nowcastProxies: [
      { id: 'tax-collections', label: 'Tax collections', weight: 0.3, elasticity: 0.8, publicationLagDays: 30 },
      { id: 'electricity-consumption', label: 'Electricity consumption', weight: 0.25, elasticity: 0.6, publicationLagDays: 45 },
      { id: 'mobile-transactions', label: 'Mobile money transactions', weight: 0.2, elasticity: 0.5, publicationLagDays: 30 },
      { id: 'imports', label: 'Merchandise imports', weight: 0.25, elasticity: 0.7, publicationLagDays: 45 },
    ],
    citation: 'Dira 2050 — USD 7,000 GDP per capita by 2050',
  },
  {
    id: 'extreme-poverty',
    goalId: 'goal-people',
    label: 'Extreme poverty rate',
    labelSw: 'Kiwango cha umaskini uliokithiri',
    unit: '% of population',
    direction: 'decrease',
    growth: 'linear',
    baseline: {
      value: 26,
      asOf: DIRA_BASELINE_DATE,
      provenance: 'seed-estimate',
      source: 'Placeholder — replace with NBS household budget survey',
    },
    targetValue: 0,
    targetDate: DIRA_TARGET_DATE,
    valueMin: 0,
    valueMax: 100,
    driverNodes: ['poverty.rate'],
    nowcastProxies: [
      { id: 'employment', label: 'Employment', weight: 0.3, elasticity: -0.7, publicationLagDays: 90 },
      { id: 'agricultural-output', label: 'Agricultural output', weight: 0.3, elasticity: -0.5, publicationLagDays: 90 },
      { id: 'mobile-transactions', label: 'Mobile money transactions', weight: 0.2, elasticity: -0.3, publicationLagDays: 30 },
      { id: 'consumer-prices', label: 'Consumer prices', weight: 0.2, elasticity: 0.4, publicationLagDays: 15 },
    ],
    citation: 'Dira 2050 — elimination of extreme poverty by 2050',
  },
  {
    id: 'life-expectancy',
    goalId: 'goal-people',
    label: 'Life expectancy at birth',
    labelSw: 'Matarajio ya kuishi',
    unit: 'years',
    direction: 'increase',
    growth: 'linear',
    baseline: {
      value: 66.5,
      asOf: DIRA_BASELINE_DATE,
      provenance: 'seed-estimate',
      source: 'Placeholder — replace with NBS vital statistics',
    },
    targetValue: 75,
    targetDate: DIRA_TARGET_DATE,
    valueMin: 0,
    valueMax: 100,
    driverNodes: ['life.expectancy'],
    nowcastProxies: [
      { id: 'health-coverage', label: 'Health facility coverage', weight: 0.5, elasticity: 0.15, publicationLagDays: 180 },
      { id: 'immunisation', label: 'Immunisation rate', weight: 0.3, elasticity: 0.1, publicationLagDays: 120 },
      { id: 'water-access', label: 'Clean water access', weight: 0.2, elasticity: 0.1, publicationLagDays: 180 },
    ],
    citation: 'Dira 2050 — life expectancy of 75 years by 2050',
  },
  {
    id: 'higher-education',
    goalId: 'goal-people',
    label: 'Access to higher education',
    labelSw: 'Upatikanaji wa elimu ya juu',
    unit: '% of eligible population',
    direction: 'increase',
    growth: 'linear',
    baseline: {
      value: 8,
      asOf: DIRA_BASELINE_DATE,
      provenance: 'seed-estimate',
      source: 'Placeholder — replace with TCU/NACTVET enrolment data',
    },
    targetValue: 25,
    targetDate: DIRA_TARGET_DATE,
    valueMin: 0,
    valueMax: 100,
    driverNodes: ['education.tertiary_enrolment'],
    nowcastProxies: [
      { id: 'tertiary-enrolment', label: 'Tertiary enrolment', weight: 0.7, elasticity: 1.0, publicationLagDays: 120 },
      { id: 'secondary-completion', label: 'Secondary completion', weight: 0.3, elasticity: 0.5, publicationLagDays: 120 },
    ],
    citation: 'Dira 2050 — at least 25% accessing higher education by 2050',
  },
  {
    id: 'formal-employment',
    goalId: 'goal-economy',
    label: 'Decent formal-sector employment',
    labelSw: 'Ajira rasmi zenye staha',
    unit: '% of workforce',
    direction: 'increase',
    growth: 'linear',
    baseline: {
      value: 15,
      asOf: DIRA_BASELINE_DATE,
      provenance: 'seed-estimate',
      source: 'Placeholder — replace with NBS integrated labour force survey',
    },
    targetValue: 50,
    targetDate: DIRA_TARGET_DATE,
    valueMin: 0,
    valueMax: 100,
    driverNodes: ['employment.formal'],
    nowcastProxies: [
      { id: 'pension-contributions', label: 'Pension contributions', weight: 0.4, elasticity: 0.8, publicationLagDays: 45 },
      { id: 'business-registrations', label: 'Business registrations', weight: 0.3, elasticity: 0.5, publicationLagDays: 30 },
      { id: 'manufacturing-output', label: 'Manufacturing output', weight: 0.3, elasticity: 0.4, publicationLagDays: 60 },
    ],
    citation: 'Dira 2050 — at least 50% in decent formal-sector employment by 2050',
  },
  {
    id: 'electricity-per-capita',
    goalId: 'goal-infrastructure',
    label: 'Electricity consumption per person',
    labelSw: 'Matumizi ya umeme kwa kila mtu',
    unit: 'kWh per person per year',
    direction: 'increase',
    growth: 'compound',
    baseline: {
      value: 130,
      asOf: DIRA_BASELINE_DATE,
      provenance: 'seed-estimate',
      source: 'Placeholder — replace with TANESCO/EWURA reporting',
    },
    targetValue: 3_000,
    targetDate: DIRA_TARGET_DATE,
    driverNodes: ['energy.consumption_per_capita'],
    nowcastProxies: [
      { id: 'electricity-consumption', label: 'Electricity consumption', weight: 0.6, elasticity: 1.0, publicationLagDays: 45 },
      { id: 'generation-capacity', label: 'Installed generation capacity', weight: 0.4, elasticity: 0.7, publicationLagDays: 30 },
    ],
    citation: 'Dira 2050 — average 3,000 kWh per person by 2050',
  },
  {
    id: 'ict-usage',
    goalId: 'goal-infrastructure',
    label: 'Citizens using ICT',
    labelSw: 'Wananchi wanaotumia TEHAMA',
    unit: '% of population',
    direction: 'increase',
    growth: 'linear',
    baseline: {
      value: 35,
      asOf: DIRA_BASELINE_DATE,
      provenance: 'seed-estimate',
      source: 'Placeholder — replace with TCRA statistics',
    },
    targetValue: 70,
    targetDate: DIRA_TARGET_DATE,
    valueMin: 0,
    valueMax: 100,
    driverNodes: ['digital.adoption'],
    nowcastProxies: [
      { id: 'internet-subscriptions', label: 'Internet subscriptions', weight: 0.5, elasticity: 0.9, publicationLagDays: 30 },
      { id: 'mobile-subscriptions', label: 'Mobile subscriptions', weight: 0.3, elasticity: 0.5, publicationLagDays: 30 },
      { id: 'mobile-transactions', label: 'Mobile money transactions', weight: 0.2, elasticity: 0.4, publicationLagDays: 30 },
    ],
    citation: 'Dira 2050 — at least 70% of citizens using ICT by 2050',
  },
  {
    id: 'digital-government',
    goalId: 'goal-governance',
    label: 'Government services delivered digitally',
    labelSw: 'Huduma za serikali kwa njia ya kidijitali',
    unit: '% of services',
    direction: 'increase',
    growth: 'linear',
    baseline: {
      value: 30,
      asOf: DIRA_BASELINE_DATE,
      provenance: 'seed-estimate',
      source: 'Placeholder — replace with e-Government Authority reporting',
    },
    targetValue: 80,
    targetDate: DIRA_TARGET_DATE,
    valueMin: 0,
    valueMax: 100,
    driverNodes: ['digital.gov_services'],
    nowcastProxies: [
      { id: 'e-service-transactions', label: 'e-Service transactions', weight: 0.6, elasticity: 0.8, publicationLagDays: 30 },
      { id: 'internet-subscriptions', label: 'Internet subscriptions', weight: 0.4, elasticity: 0.4, publicationLagDays: 30 },
    ],
    citation: 'Dira 2050 — more than 80% of government services delivered through secure digital systems by 2050',
  },
  {
    id: 'food-production',
    goalId: 'goal-economy',
    label: 'Food production index (DiraOS operationalisation)',
    labelSw: 'Kielelezo cha uzalishaji wa chakula',
    unit: 'index, 2025 = 100',
    direction: 'increase',
    growth: 'compound',
    baseline: {
      value: 100,
      asOf: DIRA_BASELINE_DATE,
      provenance: 'seed-estimate',
      source: 'DiraOS index base — replace with Ministry of Agriculture output series',
    },
    // Dira 2050 states the goal qualitatively ("among the world's leading food
    // producers"). DiraOS operationalises it as a production index so it can be
    // tracked and simulated; the 4x level is a DiraOS assumption, not a figure
    // from the Vision, and should be ratified by the Ministry of Agriculture.
    targetValue: 400,
    targetDate: DIRA_TARGET_DATE,
    driverNodes: ['agriculture.output'],
    nowcastProxies: [
      { id: 'agricultural-output', label: 'Agricultural output', weight: 0.6, elasticity: 1.0, publicationLagDays: 90 },
      { id: 'food-exports', label: 'Food exports', weight: 0.4, elasticity: 0.6, publicationLagDays: 45 },
    ],
    citation: 'Dira 2050 — Tanzania among the world’s leading food producers (qualitative; index is a DiraOS operationalisation)',
  },
];

/** Look up a target by id. */
export function getDiraTarget(id: string): DiraTarget | undefined {
  return DIRA_TARGETS.find(target => target.id === id);
}

/** All targets belonging to a national goal. */
export function getTargetsForGoal(goalId: string): DiraTarget[] {
  return DIRA_TARGETS.filter(target => target.goalId === goalId);
}
