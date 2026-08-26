import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEntry,
  institutionBook,
  missedOpportunities,
  queryBook,
  regionBook,
  sectorBook,
  type ProductMarket,
} from '@/services/dira/opportunity-book';
import { SEED_PRODUCT_MARKETS, SEED_MARKET_SOURCE } from '@/config/dira/product-markets';
import { getProduct } from '@/config/dira/classification';
import { PRE_TENDER_STAGES } from '@/types/dira-structure';

const markets = SEED_PRODUCT_MARKETS;

function marketFor(productId: string): ProductMarket {
  const market = markets.find(entry => entry.productId === productId);
  assert.ok(market, `seed market missing: ${productId}`);
  return market;
}

describe('seed product markets', () => {
  it('points every market at a classified product', () => {
    for (const market of markets) {
      assert.ok(getProduct(market.productId), `unknown product ${market.productId}`);
    }
  });

  it('labels every seed market so it cannot pass as a statistic', () => {
    for (const market of markets) {
      assert.equal(market.balance.provenance, 'seed-estimate');
      assert.equal(market.balance.source, SEED_MARKET_SOURCE);
    }
  });

  it('covers the cases the engine exists to distinguish', () => {
    const feasible = buildEntry(marketFor('edible-oil'));
    const infeasible = buildEntry(marketFor('network-equipment'));

    assert.ok((feasible?.gap.importSubstitutionUsd ?? 0) > 0, 'edible oil should be substitutable');
    assert.equal(
      infeasible?.gap.feasibility.band,
      'not-viable',
      'network equipment must screen out however large the import bill',
    );
  });
});

describe('buildEntry', () => {
  it('returns null for an unknown product rather than a hollow entry', () => {
    assert.equal(buildEntry({ ...marketFor('cement'), productId: 'not-a-product' }), null);
  });

  it('carries the product identity, sector and Kiswahili name', () => {
    const entry = buildEntry(marketFor('cement'));
    assert.equal(entry?.productName, 'Cement');
    assert.equal(entry?.productNameSw, 'Saruji');
    assert.equal(entry?.sectorId, 'sector-construction');
  });

  it('scores every entry on the Dira framework', () => {
    for (const market of markets) {
      const entry = buildEntry(market);
      assert.ok(entry);
      assert.ok(entry.score.total >= 0 && entry.score.total <= 100);
      assert.ok(entry.score.contributions.length > 0);
    }
  });
});

describe('institutionBook', () => {
  it('returns null for an unknown institution', () => {
    assert.equal(institutionBook('not-a-ministry', markets), null);
  });

  it('scopes a ministry to the products it is responsible for', () => {
    const water = institutionBook('mow', markets);
    assert.ok(water);
    assert.ok(water.entries.length > 0);
    for (const entry of water.entries) {
      assert.ok(entry.institutionIds.includes('mow'), `${entry.productId} is not a Water product`);
    }
    assert.ok(
      !water.entries.some(entry => entry.productId === 'cement'),
      'cement is not a Ministry of Water market',
    );
  });

  it('ranks entries by score, highest first', () => {
    const book = institutionBook('moa', markets);
    assert.ok(book);
    for (let index = 1; index < book.entries.length; index += 1) {
      assert.ok((book.entries[index - 1]?.score.total ?? 0) >= (book.entries[index]?.score.total ?? 0));
    }
  });

  it('totals addressable opportunity and open procurement separately', () => {
    const book = institutionBook('moa', markets);
    assert.ok(book);
    assert.ok(book.totalAddressableUsd > 0);
    assert.ok(book.totalOpenProcurementUsd > 0);
    assert.notEqual(book.totalAddressableUsd, book.totalOpenProcurementUsd);
  });

  it('reports that nothing in the book rests on official data yet', () => {
    const book = institutionBook('moa', markets);
    assert.equal(book?.officialShare, 0);
  });

  it('returns an empty book for an institution with no mapped products', () => {
    const book = institutionBook('nbs', markets);
    assert.ok(book);
    assert.deepEqual(book.entries, []);
    assert.equal(book.totalAddressableUsd, 0);
  });
});

describe('regionBook', () => {
  it('returns null for an unknown region', () => {
    assert.equal(regionBook('atlantis', markets), null);
  });

  it('scales the national gap down to the region', () => {
    const national = buildEntry(marketFor('edible-oil'));
    const mbeya = regionBook('mbeya', markets);
    const entry = mbeya?.entries.find(candidate => candidate.productId === 'edible-oil');

    assert.ok(entry && national);
    assert.ok(
      entry.gap.addressableUsd < national.gap.addressableUsd,
      'a region cannot hold the whole national opportunity',
    );
    assert.ok(entry.gap.addressableUsd > 0);
  });

  it('values the same opportunity differently where the region has a base', () => {
    // Mbeya has an agriculture base; Dar es Salaam does not.
    const mbeya = regionBook('mbeya', markets)?.entries.find(e => e.productId === 'edible-oil');
    const dar = regionBook('dar-es-salaam', markets)?.entries.find(e => e.productId === 'edible-oil');

    assert.ok(mbeya && dar);
    // Dar has far more people, so it may still be larger in absolute terms —
    // what must differ is the per-person weighting the advantage applies.
    const mbeyaPerCapita = mbeya.gap.addressableUsd / 2.3;
    const darPerCapita = dar.gap.addressableUsd / 5.4;
    assert.ok(mbeyaPerCapita > darPerCapita, 'an agricultural region should capture more per person');
  });

  it('never scales a regional share above the national total', () => {
    for (const regionId of ['dar-es-salaam', 'mbeya', 'kusini-pemba']) {
      const book = regionBook(regionId, markets);
      assert.ok(book);
      for (const entry of book.entries) {
        const national = buildEntry(marketFor(entry.productId));
        assert.ok((national?.gap.addressableUsd ?? 0) >= entry.gap.addressableUsd - 1e-6);
      }
    }
  });

  it('works for a Zanzibar region', () => {
    const book = regionBook('mjini-magharibi', markets);
    assert.ok(book);
    assert.equal(book.ownerName, 'Mjini Magharibi');
    assert.ok(book.entries.length > 0);
  });
});

describe('sectorBook', () => {
  it('scopes to a Dira transformation sector', () => {
    const book = sectorBook('sector-agriculture', markets);
    assert.ok(book);
    for (const entry of book.entries) {
      assert.equal(entry.sectorId, 'sector-agriculture');
    }
  });

  it('returns null for a sector with no classified products', () => {
    assert.equal(sectorBook('sector-creative', markets), null);
  });
});

describe('queryBook', () => {
  const book = sectorBook('sector-agriculture', markets);
  assert.ok(book);

  it('filters by capital ceiling', () => {
    const ceiling = 50_000_000;
    for (const entry of queryBook(book, { maxAddressableUsd: ceiling })) {
      assert.ok(entry.gap.addressableUsd <= ceiling);
    }
  });

  it('filters by score floor', () => {
    for (const entry of queryBook(book, { minScore: 60 })) {
      assert.ok(entry.score.total >= 60);
    }
  });

  it('answers "what can I enter before the tender opens?"', () => {
    const early = queryBook(book, { stages: [...PRE_TENDER_STAGES] });
    for (const entry of early) {
      assert.ok(PRE_TENDER_STAGES.includes(entry.stage));
    }
  });

  it('honours the limit', () => {
    assert.ok(queryBook(book, { limit: 1 }).length <= 1);
  });

  it('returns everything when unfiltered', () => {
    assert.equal(queryBook(book, {}).length, book.entries.length);
  });
});

describe('missedOpportunities', () => {
  it('ranks realistically replaceable imports, largest first', () => {
    const missed = missedOpportunities(markets);
    assert.ok(missed.length > 0);
    for (let index = 1; index < missed.length; index += 1) {
      assert.ok(
        (missed[index - 1]?.realisticallyReplaceableUsd ?? 0) >= (missed[index]?.realisticallyReplaceableUsd ?? 0),
      );
    }
  });

  it('excludes imports Tanzania could not realistically make', () => {
    // The whole point: a $320m import bill for network equipment is not a
    // $320m missed opportunity.
    const missed = missedOpportunities(markets);
    assert.ok(
      !missed.some(entry => entry.productId === 'network-equipment'),
      'an infeasible import must never be reported as a missed opportunity',
    );
  });

  it('never reports more replaceable value than was imported', () => {
    for (const entry of missedOpportunities(markets)) {
      assert.ok(entry.realisticallyReplaceableUsd <= entry.importsUsd);
    }
  });

  it('names the institutions that would own each one', () => {
    for (const entry of missedOpportunities(markets)) {
      assert.ok(entry.institutionIds.length > 0);
    }
  });

  it('honours a minimum threshold', () => {
    const threshold = 100_000_000;
    for (const entry of missedOpportunities(markets, threshold)) {
      assert.ok(entry.realisticallyReplaceableUsd > threshold);
    }
  });
});
