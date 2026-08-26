import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  OPPORTUNITY_SCORE_WEIGHTS,
  assessFeasibility,
  computeMarketGap,
  exportGaps,
  scoreInputsFromGap,
  scoreOpportunityCriteria,
  supplierConcentration,
  type FeasibilityInputs,
  type MarketBalance,
} from '@/services/dira/market-gap';

function balance(overrides: Partial<MarketBalance> = {}): MarketBalance {
  return {
    productId: 'hdpe-pipe',
    productName: 'HDPE water pipes',
    codes: { hs: '3917' },
    domesticProduction: 170_000_000,
    imports: 250_000_000,
    exports: 0,
    year: 2029,
    provenance: 'seed-estimate',
    ...overrides,
  };
}

/** Something Tanzania can plainly make: food processing. */
const feasible: FeasibilityInputs = {
  localInputs: 0.9,
  technologyAccessibility: 0.8,
  existingSkills: 0.8,
  achievableScale: 0.8,
  strategicValue: 0.9,
};

/** Something it plainly cannot: jet engines. */
const infeasible: FeasibilityInputs = {
  localInputs: 0.1,
  technologyAccessibility: 0.05,
  existingSkills: 0.1,
  achievableScale: 0.1,
  strategicValue: 0.5,
};

describe('assessFeasibility', () => {
  it('rates a product with local inputs and existing skills as highly feasible', () => {
    const result = assessFeasibility(feasible);
    assert.ok(result.score > 0.8);
    assert.equal(result.band, 'very-high');
  });

  it('refuses to treat an infeasible import as any kind of opportunity', () => {
    // The jet-engine case: a country importing them does not have a
    // jet-engine industry waiting to be built.
    const result = assessFeasibility(infeasible);
    assert.equal(result.band, 'not-viable');
    assert.equal(result.substitutableShare, 0);
  });

  it('treats a moderately feasible product as partly, not wholly, substitutable', () => {
    const result = assessFeasibility({
      localInputs: 0.6,
      technologyAccessibility: 0.5,
      existingSkills: 0.5,
      achievableScale: 0.6,
      strategicValue: 0.5,
    });
    assert.equal(result.band, 'moderate');
    assert.ok(result.substitutableShare > 0 && result.substitutableShare < 1);
  });

  it('names the binding constraints, weakest first', () => {
    const result = assessFeasibility({ ...feasible, localInputs: 0.1, existingSkills: 0.3 });
    assert.match(result.constraints[0] ?? '', /local raw materials/);
    assert.ok(result.constraints.some(constraint => /existing skills/.test(constraint)));
  });

  it('says so plainly when nothing is binding', () => {
    assert.match(assessFeasibility(feasible).constraints[0] ?? '', /no binding constraint/);
  });

  it('weights local inputs above strategic value, so wishing does not make it feasible', () => {
    const strategicOnly = assessFeasibility({
      localInputs: 0.1,
      technologyAccessibility: 0.1,
      existingSkills: 0.1,
      achievableScale: 0.1,
      strategicValue: 1,
    });
    assert.equal(strategicOnly.band, 'not-viable');
  });

  it('clamps out-of-range inputs', () => {
    const result = assessFeasibility({
      localInputs: 5,
      technologyAccessibility: -3,
      existingSkills: 0.5,
      achievableScale: 0.5,
      strategicValue: 0.5,
    });
    assert.ok(result.score >= 0 && result.score <= 1);
  });
});

describe('computeMarketGap', () => {
  it('computes apparent demand from the accounting identity', () => {
    // 170 produced + 250 imported − 0 exported = 420 demand.
    const gap = computeMarketGap(balance(), feasible);
    assert.equal(gap.domesticDemand, 420_000_000);
    assert.ok(Math.abs(gap.importDependence - 250 / 420) < 1e-9);
  });

  it('subtracts exports and inventory build-up from demand', () => {
    const gap = computeMarketGap(
      balance({ exports: 20_000_000, inventoryChange: 10_000_000 }),
      feasible,
    );
    assert.equal(gap.domesticDemand, 390_000_000);
  });

  it('never reports negative demand', () => {
    const gap = computeMarketGap(balance({ domesticProduction: 0, imports: 0, exports: 50_000_000 }), feasible);
    assert.equal(gap.domesticDemand, 0);
    assert.equal(gap.importDependence, 0);
  });

  it('scales import substitution by feasibility rather than taking the import bill', () => {
    const gap = computeMarketGap(balance(), feasible);
    assert.ok(gap.importSubstitutionUsd > 0);
    assert.ok(
      gap.importSubstitutionUsd < 250_000_000,
      'substitutable imports must be less than total imports',
    );
  });

  it('reports zero opportunity for an import it cannot make', () => {
    const gap = computeMarketGap(balance(), infeasible);
    assert.equal(gap.importSubstitutionUsd, 0);
    assert.equal(gap.addressableUsd, 0);
  });

  it('adds export headroom to the addressable total', () => {
    const withExports = computeMarketGap(balance(), feasible, {
      exportMarkets: [
        { partner: 'KE', partnerName: 'Kenya', partnerImports: 100_000_000, tanzaniaExports: 5_000_000, attainableShare: 0.2 },
      ],
    });
    const without = computeMarketGap(balance(), feasible);
    assert.ok(withExports.addressableUsd > without.addressableUsd);
    assert.ok(Math.abs(withExports.exportOpportunityUsd - 15_000_000) < 1e-6);
  });

  it('does not double-count procurement already inside the substitutable imports', () => {
    // Public demand is part of domestic demand. With 250/420 of demand
    // import-supplied, only the domestically-supplied share of an open tender
    // is additive.
    const gap = computeMarketGap(balance(), feasible, {
      procurement: { awardedUsd: 400_000_000, openUsd: 200_000_000 },
    });

    const naive = gap.importSubstitutionUsd + gap.exportOpportunityUsd + 200_000_000;
    assert.ok(gap.addressableUsd < naive, 'the overlap with imports must be netted off');
    assert.equal(gap.procurementOpportunityUsd, 200_000_000, 'the raw figure is still reported');
  });

  it('adds the whole open tender when nothing is imported', () => {
    const gap = computeMarketGap(balance({ imports: 0 }), feasible, {
      procurement: { awardedUsd: 0, openUsd: 100_000_000 },
    });
    assert.ok(Math.abs(gap.addressableUsd - 100_000_000) < 1e-6);
  });

  it('carries provenance and year through', () => {
    const gap = computeMarketGap(balance({ provenance: 'official', year: 2030 }), feasible);
    assert.equal(gap.provenance, 'official');
    assert.equal(gap.year, 2030);
  });
});

describe('exportGaps', () => {
  it('measures headroom above the share already held', () => {
    const [gap] = exportGaps([
      { partner: 'CN', partnerName: 'China', partnerImports: 1_000_000_000, tanzaniaExports: 30_000_000, attainableShare: 0.1 },
    ]);
    assert.ok(Math.abs((gap?.currentShare ?? 0) - 0.03) < 1e-9);
    assert.ok(Math.abs((gap?.opportunityUsd ?? 0) - 70_000_000) < 1e-6);
  });

  it('reports no opportunity where Tanzania already exceeds its attainable share', () => {
    const [gap] = exportGaps([
      { partner: 'KE', partnerName: 'Kenya', partnerImports: 100_000_000, tanzaniaExports: 40_000_000, attainableShare: 0.2 },
    ]);
    assert.equal(gap?.opportunityUsd, 0, 'a market to defend is not a market to chase');
  });

  it('ranks partners by the size of the opportunity', () => {
    const gaps = exportGaps([
      { partner: 'A', partnerName: 'A', partnerImports: 10_000_000, tanzaniaExports: 0, attainableShare: 0.1 },
      { partner: 'B', partnerName: 'B', partnerImports: 1_000_000_000, tanzaniaExports: 0, attainableShare: 0.1 },
    ]);
    assert.equal(gaps[0]?.partner, 'B');
  });

  it('handles a partner that imports nothing', () => {
    const [gap] = exportGaps([
      { partner: 'X', partnerName: 'X', partnerImports: 0, tanzaniaExports: 0, attainableShare: 0.5 },
    ]);
    assert.equal(gap?.currentShare, 0);
    assert.equal(gap?.opportunityUsd, 0);
  });
});

describe('supplierConcentration', () => {
  it('reports who controls a public market', () => {
    const result = supplierConcentration({
      awardedUsd: 600_000_000,
      openUsd: 200_000_000,
      supplierShares: [
        { supplier: 'A', awardedUsd: 240_000_000 },
        { supplier: 'B', awardedUsd: 150_000_000 },
        { supplier: 'C', awardedUsd: 110_000_000 },
        { supplier: 'Others', awardedUsd: 100_000_000 },
      ],
    });

    assert.equal(result.shares[0]?.supplier, 'A');
    assert.ok(Math.abs(result.topShare - 0.4) < 1e-9);
    assert.ok(result.herfindahl > 0 && result.herfindahl <= 1);
  });

  it('distinguishes a captured market from a fragmented one', () => {
    const captured = supplierConcentration({
      awardedUsd: 100,
      openUsd: 0,
      supplierShares: [{ supplier: 'Monopolist', awardedUsd: 100 }],
    });
    const fragmented = supplierConcentration({
      awardedUsd: 100,
      openUsd: 0,
      supplierShares: Array.from({ length: 10 }, (_, index) => ({ supplier: `S${index}`, awardedUsd: 10 })),
    });

    assert.ok(Math.abs(captured.herfindahl - 1) < 1e-9);
    assert.ok(fragmented.herfindahl < 0.2);
  });

  it('returns an empty position when no awards are recorded', () => {
    const result = supplierConcentration({ awardedUsd: 0, openUsd: 100 });
    assert.deepEqual(result.shares, []);
    assert.equal(result.herfindahl, 0);
  });
});

describe('scoreOpportunityCriteria', () => {
  it('weights sum to one, so the score is a real 0..100', () => {
    const total = Object.values(OPPORTUNITY_SCORE_WEIGHTS).reduce((sum, weight) => sum + weight, 0);
    assert.ok(Math.abs(total - 1) < 1e-9);
  });

  it('scores a perfect opportunity at 100 and an empty one at 0', () => {
    const criteria = Object.keys(OPPORTUNITY_SCORE_WEIGHTS) as Array<keyof typeof OPPORTUNITY_SCORE_WEIGHTS>;
    const all = (value: number) =>
      Object.fromEntries(criteria.map(criterion => [criterion, value])) as Record<
        keyof typeof OPPORTUNITY_SCORE_WEIGHTS,
        number
      >;

    assert.ok(Math.abs(scoreOpportunityCriteria(all(100)).total - 100) < 1e-9);
    assert.equal(scoreOpportunityCriteria(all(0)).total, 0);
  });

  it('explains itself, largest contribution first', () => {
    const criteria = Object.keys(OPPORTUNITY_SCORE_WEIGHTS) as Array<keyof typeof OPPORTUNITY_SCORE_WEIGHTS>;
    const inputs = Object.fromEntries(criteria.map(criterion => [criterion, 50])) as Record<
      keyof typeof OPPORTUNITY_SCORE_WEIGHTS,
      number
    >;
    inputs.marketSize = 100;

    const result = scoreOpportunityCriteria(inputs);
    assert.equal(result.contributions[0]?.criterion, 'marketSize');
    for (let index = 1; index < result.contributions.length; index += 1) {
      assert.ok((result.contributions[index - 1]?.contribution ?? 0) >= (result.contributions[index]?.contribution ?? 0));
    }
  });

  it('clamps out-of-range criterion values', () => {
    const criteria = Object.keys(OPPORTUNITY_SCORE_WEIGHTS) as Array<keyof typeof OPPORTUNITY_SCORE_WEIGHTS>;
    const inputs = Object.fromEntries(criteria.map(criterion => [criterion, 500])) as Record<
      keyof typeof OPPORTUNITY_SCORE_WEIGHTS,
      number
    >;
    assert.ok(scoreOpportunityCriteria(inputs).total <= 100);
  });
});

describe('scoreInputsFromGap', () => {
  const diraCriteria = {
    jobCreation: 70,
    valueAddition: 80,
    sectorLinkages: 60,
    regionalAdvantage: 50,
    strategicImportance: 75,
  };

  it('derives the market-facing criteria from the gap', () => {
    const gap = computeMarketGap(balance(), feasible);
    const inputs = scoreInputsFromGap(gap, diraCriteria);

    assert.ok(Math.abs(inputs.domesticSupplyGap - gap.importDependence * 100) < 1e-9);
    assert.ok(Math.abs(inputs.easeOfProduction - gap.feasibility.score * 100) < 1e-9);
    assert.ok(inputs.marketSize > 0 && inputs.marketSize <= 100);
  });

  it('passes the Dira criteria through untouched, since a trade balance cannot supply them', () => {
    const inputs = scoreInputsFromGap(computeMarketGap(balance(), feasible), diraCriteria);
    assert.equal(inputs.jobCreation, 70);
    assert.equal(inputs.valueAddition, 80);
    assert.equal(inputs.sectorLinkages, 60);
  });

  it('saturates market size rather than letting one huge market dominate', () => {
    const huge = computeMarketGap(balance({ domesticProduction: 1e12, imports: 1e12 }), feasible);
    assert.equal(scoreInputsFromGap(huge, diraCriteria).marketSize, 100);
  });

  it('scores an infeasible product low on ease of production', () => {
    const gap = computeMarketGap(balance(), infeasible);
    const inputs = scoreInputsFromGap(gap, diraCriteria);
    assert.ok(inputs.easeOfProduction < 40);
    assert.ok(scoreOpportunityCriteria(inputs).total < scoreOpportunityCriteria(
      scoreInputsFromGap(computeMarketGap(balance(), feasible), diraCriteria),
    ).total);
  });
});
