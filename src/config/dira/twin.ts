/**
 * The national digital twin: Tanzania's economy as a directed elasticity graph.
 *
 * This is the substrate every "what if" in DiraOS runs on. A lever (more
 * generation capacity, cheaper logistics, higher agricultural productivity)
 * injects a percentage shock at one node; the shock propagates along edges,
 * scaled by elasticity and delayed by lag, until it reaches the Dira 2050
 * target nodes.
 *
 * That single mechanism covers scenario simulation, project appraisal, policy
 * testing and budget optimisation — they differ only in which node is shocked
 * and by how much.
 *
 * ## Calibration status
 *
 * The elasticities below are **structural priors**, not econometric estimates.
 * They encode direction and rough magnitude from development-economics
 * literature and the causal chains Dira 2050 itself describes. They are good
 * enough to rank interventions against each other; they are not good enough to
 * quote as point forecasts. Replacing them with coefficients estimated on
 * Tanzanian time series is the single highest-value calibration task — see
 * `docs/dira/calibration.md`.
 */

import { DIRA_SECTORS } from '@/config/dira/vision';
import type { TwinEdge, TwinNode } from '@/services/dira/types';

export const TWIN_NODES: TwinNode[] = [
  // Strategic drivers
  { id: 'energy.generation', label: 'Installed generation capacity', unit: 'MW', domain: 'energy' },
  { id: 'energy.consumption_per_capita', label: 'Electricity per person', unit: 'kWh/person', domain: 'energy' },
  { id: 'transport.freight_capacity', label: 'Freight capacity', unit: 'tonne-km', domain: 'transport' },
  { id: 'transport.logistics_cost', label: 'Logistics cost', unit: 'USD/tonne-km', domain: 'transport' },
  { id: 'digital.adoption', label: 'Digital adoption', unit: '% of population', domain: 'digital' },
  { id: 'digital.gov_services', label: 'Digital government services', unit: '% of services', domain: 'digital' },
  { id: 'rnd.intensity', label: 'R&D intensity', unit: '% of GDP', domain: 'science' },

  // Human capital
  { id: 'education.tertiary_enrolment', label: 'Tertiary enrolment', unit: '% of cohort', domain: 'education' },
  { id: 'education.skills', label: 'Workforce skills', unit: 'index', domain: 'education' },
  { id: 'health.services', label: 'Health service coverage', unit: '% of population', domain: 'health' },
  { id: 'water.access', label: 'Clean water access', unit: '% of population', domain: 'health' },
  { id: 'life.expectancy', label: 'Life expectancy', unit: 'years', domain: 'health' },

  // Production
  { id: 'agriculture.productivity', label: 'Agricultural productivity', unit: 'tonnes/ha', domain: 'agriculture' },
  { id: 'agriculture.output', label: 'Agricultural output', unit: 'index', domain: 'agriculture' },
  { id: 'agriculture.farmgate_price', label: 'Farm-gate price', unit: 'TZS/kg', domain: 'agriculture' },
  { id: 'agriculture.income', label: 'Agricultural household income', unit: 'TZS', domain: 'agriculture' },
  { id: 'agroprocessing.capacity', label: 'Agro-processing capacity', unit: 'tonnes/year', domain: 'agriculture' },
  { id: 'manufacturing.output', label: 'Manufacturing output', unit: 'index', domain: 'manufacturing' },
  { id: 'mining.output', label: 'Mining output', unit: 'index', domain: 'mining' },
  { id: 'tourism.output', label: 'Tourism output', unit: 'index', domain: 'tourism' },
  { id: 'construction.output', label: 'Construction output', unit: 'index', domain: 'construction' },
  { id: 'blue_economy.output', label: 'Blue economy output', unit: 'index', domain: 'blue-economy' },
  { id: 'creative.output', label: 'Sports and creative output', unit: 'index', domain: 'creative' },
  { id: 'services.output', label: 'Services output', unit: 'index', domain: 'services' },
  { id: 'finance.credit', label: 'Credit to private sector', unit: '% of GDP', domain: 'finance' },

  // Aggregates and outcomes
  { id: 'trade.exports', label: 'Exports', unit: 'USD', domain: 'trade' },
  { id: 'employment.formal', label: 'Formal employment', unit: '% of workforce', domain: 'employment' },
  { id: 'income.household', label: 'Household income', unit: 'TZS', domain: 'welfare' },
  { id: 'poverty.rate', label: 'Extreme poverty rate', unit: '% of population', domain: 'welfare' },
  { id: 'gdp.total', label: 'GDP', unit: 'USD', domain: 'macro' },
  { id: 'gdp.per_capita', label: 'GDP per person', unit: 'USD/person', domain: 'macro' },
  { id: 'population.total', label: 'Population', unit: 'people', domain: 'macro' },
  { id: 'revenue.tax', label: 'Tax revenue', unit: 'TZS', domain: 'fiscal' },
  { id: 'governance.efficiency', label: 'Institutional efficiency', unit: 'index', domain: 'governance' },
];

/**
 * Sector output feeds GDP in proportion to the sector's share of GDP: a 1% rise
 * in a sector worth 8% of the economy lifts GDP by 0.08%. Deriving these edges
 * from {@link DIRA_SECTORS} keeps the accounting identity intact when shares
 * are updated with real national accounts.
 */
const SECTOR_GDP_EDGES: TwinEdge[] = DIRA_SECTORS.map(sector => ({
  from: sector.primaryNode,
  to: 'gdp.total',
  elasticity: sector.gdpShare,
  lagYears: 1,
  rationale: `${sector.label} is ~${(sector.gdpShare * 100).toFixed(0)}% of GDP, so output moves GDP proportionally`,
}));

const STRUCTURAL_EDGES: TwinEdge[] = [
  // Energy — Dira 2050 names energy a strategic driver; it gates industry.
  { from: 'energy.generation', to: 'energy.consumption_per_capita', elasticity: 0.9, lagYears: 2, rationale: 'Generation capacity is the binding constraint on per-capita consumption' },
  { from: 'energy.generation', to: 'manufacturing.output', elasticity: 0.35, lagYears: 3, rationale: 'Reliable power unlocks industrial capacity utilisation' },
  { from: 'energy.generation', to: 'agroprocessing.capacity', elasticity: 0.3, lagYears: 3, rationale: 'Cold chain and processing are electricity-intensive' },
  { from: 'energy.consumption_per_capita', to: 'services.output', elasticity: 0.15, lagYears: 2, rationale: 'Powered premises expand service delivery' },

  // Transport — integrated transport is a named strategic driver.
  { from: 'transport.freight_capacity', to: 'transport.logistics_cost', elasticity: -0.4, lagYears: 2, rationale: 'Added capacity relieves congestion and lowers unit haulage cost' },
  { from: 'transport.logistics_cost', to: 'agriculture.farmgate_price', elasticity: -0.5, lagYears: 1, rationale: 'Haulage cost is deducted from the price reaching the farmer' },
  { from: 'transport.logistics_cost', to: 'trade.exports', elasticity: -0.35, lagYears: 2, rationale: 'Landed cost determines export competitiveness' },
  { from: 'transport.logistics_cost', to: 'manufacturing.output', elasticity: -0.25, lagYears: 2, rationale: 'Input and distribution costs shape industrial margins' },

  // Agriculture — the largest employer, and a Dira transformation sector.
  { from: 'agriculture.productivity', to: 'agriculture.output', elasticity: 0.8, lagYears: 2, rationale: 'Yield gains translate almost directly into output' },
  { from: 'agriculture.output', to: 'agroprocessing.capacity', elasticity: 0.25, lagYears: 2, rationale: 'Surplus volume pulls processing investment' },
  { from: 'agriculture.output', to: 'trade.exports', elasticity: 0.3, lagYears: 1, rationale: 'Surplus above domestic demand is exported' },
  { from: 'agriculture.output', to: 'agriculture.income', elasticity: 0.5, lagYears: 1, rationale: 'Volume lifts farm revenue at given prices' },
  { from: 'agriculture.farmgate_price', to: 'agriculture.income', elasticity: 0.6, lagYears: 1, rationale: 'Price is the other half of farm revenue' },
  { from: 'agroprocessing.capacity', to: 'manufacturing.output', elasticity: 0.3, lagYears: 2, rationale: 'Agro-processing is counted in manufacturing' },
  { from: 'agroprocessing.capacity', to: 'employment.formal', elasticity: 0.25, lagYears: 2, rationale: 'Processing plants create payroll jobs from informal farm labour' },
  { from: 'agroprocessing.capacity', to: 'trade.exports', elasticity: 0.3, lagYears: 2, rationale: 'Value addition raises export unit values' },

  // Industry and services
  { from: 'manufacturing.output', to: 'employment.formal', elasticity: 0.4, lagYears: 2, rationale: 'Manufacturing is the densest source of formal jobs' },
  { from: 'manufacturing.output', to: 'trade.exports', elasticity: 0.45, lagYears: 2, rationale: 'Manufactured goods diversify the export basket' },
  { from: 'tourism.output', to: 'trade.exports', elasticity: 0.4, lagYears: 1, rationale: 'Tourism receipts are a services export' },
  { from: 'tourism.output', to: 'employment.formal', elasticity: 0.3, lagYears: 1, rationale: 'Hospitality formalises service employment' },
  { from: 'mining.output', to: 'trade.exports', elasticity: 0.5, lagYears: 1, rationale: 'Minerals are predominantly exported' },
  { from: 'mining.output', to: 'revenue.tax', elasticity: 0.3, lagYears: 1, rationale: 'Royalties and mineral taxes accrue directly to revenue' },
  { from: 'construction.output', to: 'employment.formal', elasticity: 0.3, lagYears: 1, rationale: 'Construction absorbs semi-skilled labour into contracts' },
  { from: 'blue_economy.output', to: 'trade.exports', elasticity: 0.2, lagYears: 2, rationale: 'Fisheries and marine products reach export markets' },
  { from: 'creative.output', to: 'employment.formal', elasticity: 0.1, lagYears: 1, rationale: 'Creative industries formalise youth employment' },
  { from: 'services.output', to: 'employment.formal', elasticity: 0.2, lagYears: 1, rationale: 'Service firms hire on contract' },
  { from: 'finance.credit', to: 'manufacturing.output', elasticity: 0.2, lagYears: 2, rationale: 'Working capital constrains industrial expansion' },
  { from: 'finance.credit', to: 'construction.output', elasticity: 0.25, lagYears: 2, rationale: 'Construction is credit-financed' },
  { from: 'finance.credit', to: 'agriculture.productivity', elasticity: 0.15, lagYears: 3, rationale: 'Input finance raises yields' },

  // Digital transformation — a named strategic driver.
  { from: 'digital.adoption', to: 'services.output', elasticity: 0.25, lagYears: 2, rationale: 'Digital channels expand the addressable service market' },
  { from: 'digital.adoption', to: 'finance.credit', elasticity: 0.2, lagYears: 2, rationale: 'Digital identity and payments extend credit access' },
  { from: 'digital.adoption', to: 'digital.gov_services', elasticity: 0.3, lagYears: 2, rationale: 'Citizen connectivity is a precondition for digital service delivery' },
  { from: 'digital.gov_services', to: 'governance.efficiency', elasticity: 0.4, lagYears: 2, rationale: 'Digitised processes cut discretion and turnaround time' },
  { from: 'digital.gov_services', to: 'revenue.tax', elasticity: 0.15, lagYears: 2, rationale: 'Digital filing widens the tax net' },
  { from: 'governance.efficiency', to: 'manufacturing.output', elasticity: 0.1, lagYears: 3, rationale: 'Permitting and customs speed affect industrial throughput' },
  { from: 'governance.efficiency', to: 'finance.credit', elasticity: 0.15, lagYears: 3, rationale: 'Contract enforcement lowers lending risk' },

  // Science, technology, R&D — named strategic drivers.
  { from: 'rnd.intensity', to: 'agriculture.productivity', elasticity: 0.2, lagYears: 5, rationale: 'Seed, soil and extension research raise yields with long lags' },
  { from: 'rnd.intensity', to: 'manufacturing.output', elasticity: 0.15, lagYears: 5, rationale: 'Process innovation lifts industrial productivity' },
  { from: 'rnd.intensity', to: 'digital.adoption', elasticity: 0.1, lagYears: 3, rationale: 'Local technical capacity accelerates diffusion' },

  // Human capital
  { from: 'education.tertiary_enrolment', to: 'education.skills', elasticity: 0.8, lagYears: 4, rationale: 'Graduates enter the workforce after completion' },
  { from: 'education.skills', to: 'manufacturing.output', elasticity: 0.2, lagYears: 5, rationale: 'Technical skills raise industrial productivity' },
  { from: 'education.skills', to: 'services.output', elasticity: 0.25, lagYears: 5, rationale: 'Tradable services are skill-intensive' },
  { from: 'education.skills', to: 'rnd.intensity', elasticity: 0.3, lagYears: 5, rationale: 'Research capacity depends on the graduate pipeline' },
  { from: 'education.skills', to: 'employment.formal', elasticity: 0.25, lagYears: 4, rationale: 'Qualified workers are hired into formal contracts' },
  { from: 'health.services', to: 'life.expectancy', elasticity: 0.15, lagYears: 5, rationale: 'Service coverage reduces avoidable mortality' },
  { from: 'water.access', to: 'life.expectancy', elasticity: 0.05, lagYears: 5, rationale: 'Clean water cuts waterborne disease burden' },
  { from: 'income.household', to: 'life.expectancy', elasticity: 0.08, lagYears: 5, rationale: 'Income improves nutrition and care-seeking' },

  // Macro closure
  { from: 'trade.exports', to: 'gdp.total', elasticity: 0.15, lagYears: 1, rationale: 'Net exports contribute to output and relieve the FX constraint' },
  { from: 'gdp.total', to: 'gdp.per_capita', elasticity: 1.0, lagYears: 0, rationale: 'Accounting identity: per-capita GDP is GDP over population' },
  { from: 'population.total', to: 'gdp.per_capita', elasticity: -1.0, lagYears: 0, rationale: 'Accounting identity: the denominator' },
  { from: 'gdp.total', to: 'revenue.tax', elasticity: 1.0, lagYears: 1, rationale: 'Revenue scales with the tax base at a constant effort ratio' },
  { from: 'gdp.per_capita', to: 'income.household', elasticity: 0.8, lagYears: 1, rationale: 'Most of per-capita output accrues to households' },
  { from: 'employment.formal', to: 'income.household', elasticity: 0.4, lagYears: 1, rationale: 'Formal wages exceed informal earnings' },
  { from: 'income.household', to: 'poverty.rate', elasticity: -0.9, lagYears: 2, rationale: 'Income growth lifts households over the poverty line' },
  { from: 'employment.formal', to: 'poverty.rate', elasticity: -0.5, lagYears: 2, rationale: 'Formal employment provides stable income' },
  { from: 'agriculture.income', to: 'poverty.rate', elasticity: -0.35, lagYears: 2, rationale: 'Most of the extreme poor are in farm households' },

  // Fiscal reinvestment — the loop that lets growth fund the next intervention.
  { from: 'revenue.tax', to: 'health.services', elasticity: 0.35, lagYears: 2, rationale: 'Fiscal space funds health delivery' },
  { from: 'revenue.tax', to: 'education.tertiary_enrolment', elasticity: 0.3, lagYears: 3, rationale: 'Fiscal space funds tertiary places' },
  { from: 'revenue.tax', to: 'transport.freight_capacity', elasticity: 0.25, lagYears: 3, rationale: 'Public investment builds transport capacity' },
  { from: 'revenue.tax', to: 'energy.generation', elasticity: 0.25, lagYears: 3, rationale: 'Public and guaranteed investment builds generation' },
  { from: 'revenue.tax', to: 'water.access', elasticity: 0.2, lagYears: 3, rationale: 'Public investment extends water networks' },
];

export const TWIN_EDGES: TwinEdge[] = [...STRUCTURAL_EDGES, ...SECTOR_GDP_EDGES];

/** Adjacency index, built once. */
const OUTGOING = new Map<string, TwinEdge[]>();
for (const edge of TWIN_EDGES) {
  const list = OUTGOING.get(edge.from);
  if (list) list.push(edge);
  else OUTGOING.set(edge.from, [edge]);
}

/** Edges leaving a node. Returns an empty array for unknown or sink nodes. */
export function getOutgoingEdges(nodeId: string): readonly TwinEdge[] {
  return OUTGOING.get(nodeId) ?? [];
}

/** Look up a twin node definition. */
export function getTwinNode(nodeId: string): TwinNode | undefined {
  return TWIN_NODES.find(node => node.id === nodeId);
}

/** True when the node exists in the twin. */
export function isTwinNode(nodeId: string): boolean {
  return TWIN_NODES.some(node => node.id === nodeId);
}
