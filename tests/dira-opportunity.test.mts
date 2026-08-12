import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INTERVENTION_TEMPLATES,
  detectOpportunities,
  regionOpportunityProfile,
  scoreOpportunity,
} from '@/services/dira/opportunity';
import { DIRA_REGIONS } from '@/config/dira/regions';
import { TWIN_NODES } from '@/config/dira/twin';
import type { DiraRegion, DiraTarget } from '@/services/dira/types';

const NOW = '2030-01-01';

const targets: DiraTarget[] = [
  {
    id: 'gdp-total',
    goalId: 'goal-economy',
    label: 'National economy size',
    labelSw: 'Uchumi',
    unit: 'USD',
    direction: 'increase',
    growth: 'compound',
    baseline: { value: 85e9, asOf: '2025-12-31', provenance: 'seed-estimate' },
    targetValue: 1e12,
    targetDate: '2050-12-31',
    driverNodes: ['gdp.total'],
    nowcastProxies: [],
    latest: { value: 95e9, asOf: NOW, provenance: 'seed-estimate' },
    citation: 'test',
  },
  {
    id: 'formal-employment',
    goalId: 'goal-economy',
    label: 'Decent formal-sector employment',
    labelSw: 'Ajira rasmi',
    unit: '% of workforce',
    direction: 'increase',
    growth: 'linear',
    baseline: { value: 15, asOf: '2025-12-31', provenance: 'seed-estimate' },
    targetValue: 50,
    targetDate: '2050-12-31',
    valueMin: 0,
    valueMax: 100,
    driverNodes: ['employment.formal'],
    nowcastProxies: [],
    latest: { value: 16, asOf: NOW, provenance: 'seed-estimate' },
    citation: 'test',
  },
];

function region(overrides: Partial<DiraRegion> = {}): DiraRegion {
  return {
    id: 'test-region',
    name: 'Test Region',
    zone: 'Test',
    lat: 0,
    lon: 0,
    sectorStrengths: ['sector-agriculture'],
    constraints: { 'agroprocessing.capacity': 0.8 },
    populationM: 2,
    populationProvenance: 'seed-estimate',
    ...overrides,
  };
}

describe('intervention templates', () => {
  it('targets only nodes that exist in the twin', () => {
    const ids = new Set(TWIN_NODES.map(node => node.id));
    for (const template of INTERVENTION_TEMPLATES) {
      assert.ok(ids.has(template.nodeId), `${template.id} points at unknown node ${template.nodeId}`);
    }
  });

  it('gives every template a positive capital cost', () => {
    for (const template of INTERVENTION_TEMPLATES) {
      assert.ok(template.capexPerPercentUsd > 0, `${template.id} needs a capital cost`);
    }
  });
});

describe('region data integrity', () => {
  it('constrains only nodes that exist in the twin', () => {
    const ids = new Set(TWIN_NODES.map(node => node.id));
    for (const entry of DIRA_REGIONS) {
      for (const nodeId of Object.keys(entry.constraints)) {
        assert.ok(ids.has(nodeId), `${entry.id} constrains unknown node ${nodeId}`);
      }
    }
  });

  it('keeps severities inside 0..1 and coordinates inside Tanzania', () => {
    for (const entry of DIRA_REGIONS) {
      for (const [nodeId, severity] of Object.entries(entry.constraints)) {
        assert.ok(severity >= 0 && severity <= 1, `${entry.id}/${nodeId} severity out of range`);
      }
      assert.ok(entry.lat > -12 && entry.lat < 0, `${entry.id} latitude outside Tanzania`);
      assert.ok(entry.lon > 28 && entry.lon < 42, `${entry.id} longitude outside Tanzania`);
    }
  });

  it('uses unique region ids', () => {
    assert.equal(new Set(DIRA_REGIONS.map(entry => entry.id)).size, DIRA_REGIONS.length);
  });
});

describe('scoreOpportunity', () => {
  const template = INTERVENTION_TEMPLATES.find(candidate => candidate.nodeId === 'agroprocessing.capacity');
  assert.ok(template, 'agro-processing template must exist');

  it('produces a score inside 0..100 with all five Dira criteria populated', () => {
    const opportunity = scoreOpportunity(template, region(), targets, NOW);
    assert.ok(opportunity.score >= 0 && opportunity.score <= 100);
    for (const value of Object.values(opportunity.scores)) {
      assert.ok(value >= 0 && value <= 100);
    }
  });

  it('scores a more severe bottleneck higher', () => {
    const mild = scoreOpportunity(template, region({ constraints: { 'agroprocessing.capacity': 0.2 } }), targets, NOW);
    const severe = scoreOpportunity(template, region({ constraints: { 'agroprocessing.capacity': 0.9 } }), targets, NOW);
    assert.ok(severe.score > mild.score);
  });

  it('sizes the investment with the scale of the intervention', () => {
    const small = scoreOpportunity(template, region({ populationM: 0.5 }), targets, NOW);
    const large = scoreOpportunity(template, region({ populationM: 6 }), targets, NOW);
    assert.ok(large.investmentUsd > small.investmentUsd);
    assert.ok(small.investmentUsd > 0);
  });

  it('reports jobs, exports and GDP in national units rather than percentages', () => {
    const opportunity = scoreOpportunity(template, region(), targets, NOW);
    assert.ok(opportunity.jobsCreated > 0, 'agro-processing should create formal jobs');
    assert.ok(opportunity.exportImpactUsdPerYear > 0);
    assert.ok(opportunity.gdpImpactUsd > 0);
  });

  it('names the Dira targets it moves', () => {
    const opportunity = scoreOpportunity(template, region(), targets, NOW);
    assert.ok(opportunity.targetsAffected.includes('gdp-total'));
    assert.ok(opportunity.targetsAffected.includes('formal-employment'));
  });

  it('scores zero-severity constraints at the floor', () => {
    const none = scoreOpportunity(template, region({ constraints: {} }), targets, NOW);
    assert.equal(none.nationalShock, 0);
    assert.equal(none.jobsCreated, 0);
  });
});

describe('detectOpportunities', () => {
  it('returns opportunities ranked by score', () => {
    const found = detectOpportunities(targets, { asOf: NOW });
    assert.ok(found.length > 0);
    for (let index = 1; index < found.length; index += 1) {
      assert.ok((found[index - 1]?.score ?? 0) >= (found[index]?.score ?? 0));
    }
  });

  it('only proposes interventions where the region records the constraint', () => {
    const found = detectOpportunities(targets, { asOf: NOW });
    for (const opportunity of found) {
      const source = DIRA_REGIONS.find(entry => entry.id === opportunity.regionId);
      assert.ok((source?.constraints[opportunity.nodeId] ?? 0) > 0);
    }
  });

  it('filters by region', () => {
    const found = detectOpportunities(targets, { asOf: NOW, regionId: 'mbeya' });
    assert.ok(found.length > 0);
    assert.ok(found.every(opportunity => opportunity.regionId === 'mbeya'));
  });

  it('filters by capital ceiling', () => {
    const ceiling = 5_000_000;
    const found = detectOpportunities(targets, { asOf: NOW, maxInvestmentUsd: ceiling });
    assert.ok(found.every(opportunity => opportunity.investmentUsd <= ceiling));
  });

  it('filters by sector', () => {
    const found = detectOpportunities(targets, { asOf: NOW, sectorIds: ['sector-agriculture'] });
    assert.ok(found.length > 0);
    assert.ok(found.every(opportunity => opportunity.sectorIds.includes('sector-agriculture')));
  });

  it('honours the result limit', () => {
    assert.equal(detectOpportunities(targets, { asOf: NOW, limit: 3 }).length, 3);
  });
});

describe('regionOpportunityProfile', () => {
  it('lists a region’s gaps most severe first', () => {
    const profile = regionOpportunityProfile('mbeya', targets, NOW);
    assert.equal(profile.region?.id, 'mbeya');
    for (let index = 1; index < profile.gaps.length; index += 1) {
      assert.ok((profile.gaps[index - 1]?.severity ?? 0) >= (profile.gaps[index]?.severity ?? 0));
    }
    assert.ok(profile.opportunities.length > 0);
  });

  it('returns an empty profile for an unknown region', () => {
    const profile = regionOpportunityProfile('atlantis', targets, NOW);
    assert.equal(profile.region, undefined);
    assert.deepEqual(profile.opportunities, []);
  });
});
