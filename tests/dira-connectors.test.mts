import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DATA_CONNECTORS,
  aggregateProcurement,
  aggregateTrade,
  connectorReadiness,
  getConnector,
  liveConnectors,
  normaliseComtradeRow,
  normaliseOcdsRelease,
  stageFromOcdsTag,
  type OcdsRelease,
  type ProcurementRecord,
} from '@/services/dira/connectors';
import {
  CLASSIFICATION_SYSTEMS,
  CLASSIFIED_PRODUCTS,
  findByCode,
  getProduct,
  getProductsByInstitution,
  getProductsBySector,
  isCrosswalkComplete,
  productsWithoutTradeCodes,
  translateCode,
} from '@/config/dira/classification';
import { DIRA_SECTORS } from '@/config/dira/vision';
import { getInstitution } from '@/config/dira/institutions';
import { isTwinNode } from '@/config/dira/twin';

describe('classification crosswalk', () => {
  it('uses unique product ids', () => {
    assert.equal(new Set(CLASSIFIED_PRODUCTS.map(p => p.id)).size, CLASSIFIED_PRODUCTS.length);
  });

  it('anchors every product to a real sector, institution and twin node', () => {
    const sectorIds = new Set(DIRA_SECTORS.map(sector => sector.id));
    for (const product of CLASSIFIED_PRODUCTS) {
      assert.ok(sectorIds.has(product.sectorId), `${product.id} has unknown sector ${product.sectorId}`);
      assert.ok(product.institutionIds.length > 0, `${product.id} has no responsible institution`);
      for (const institutionId of product.institutionIds) {
        assert.ok(getInstitution(institutionId), `${product.id} names unknown institution ${institutionId}`);
      }
      if (product.twinNodeId) {
        assert.ok(isTwinNode(product.twinNodeId), `${product.id} points at unknown node ${product.twinNodeId}`);
      }
    }
  });

  it('gives every product a Kiswahili name', () => {
    for (const product of CLASSIFIED_PRODUCTS) {
      assert.ok(product.nameSw.length > 0, `${product.id} has no Kiswahili name`);
    }
  });

  it('joins a trade code to a procurement code — the whole point of the file', () => {
    // An HDPE pipe import line and an HDPE pipe tender are the same market.
    assert.equal(translateCode('hs', '3917', 'unspsc'), '40170000');
    assert.equal(translateCode('unspsc', '40170000', 'hs'), '3917');
  });

  it('matches a detailed HS line against a coarser heading', () => {
    // Comtrade reports six digits; the crosswalk maps four.
    assert.equal(findByCode('hs', '391721')?.id, 'hdpe-pipe');
  });

  it('prefers an exact match over a prefix match', () => {
    assert.equal(findByCode('hs', '3917')?.id, 'hdpe-pipe');
  });

  it('returns nothing for an unmapped or empty code', () => {
    assert.equal(findByCode('hs', '9999'), undefined);
    assert.equal(findByCode('hs', '   '), undefined);
    assert.equal(translateCode('hs', '9999', 'cpv'), undefined);
  });

  it('reports which systems a product is missing rather than implying completeness', () => {
    // Services have no HS code — trade statistics do not cover them that way.
    const software = getProduct('software-services');
    assert.ok(software);
    const coverage = isCrosswalkComplete(software);
    assert.equal(coverage.complete, false);
    assert.ok(coverage.missing.includes('hs'));
    assert.ok(coverage.mapped.includes('unspsc'));
  });

  it('lists the products that cannot be joined to trade data', () => {
    const unmapped = productsWithoutTradeCodes().map(product => product.id);
    assert.ok(unmapped.includes('software-services'));
    assert.ok(!unmapped.includes('cement'));
  });

  it('reports full coverage for a fully mapped good', () => {
    const cement = getProduct('cement');
    assert.ok(cement);
    const coverage = isCrosswalkComplete(cement);
    assert.equal(coverage.complete, true);
    assert.equal(coverage.mapped.length, CLASSIFICATION_SYSTEMS.length);
  });

  it('filters by sector and by institution', () => {
    assert.ok(getProductsBySector('sector-agriculture').length > 0);
    assert.ok(getProductsByInstitution('moe').some(product => product.id === 'solar-pv'));
  });
});

describe('connector registry', () => {
  it('uses unique ids and declares a contribution for each source', () => {
    assert.equal(new Set(DATA_CONNECTORS.map(c => c.id)).size, DATA_CONNECTORS.length);
    for (const connector of DATA_CONNECTORS) {
      assert.ok(connector.contribution.length > 20, `${connector.id} needs a real contribution note`);
      assert.match(connector.homepage, /^https:\/\//);
    }
  });

  it('includes the sources the opportunity engine depends on', () => {
    for (const id of ['nest', 'comtrade', 'faostat', 'nbs', 'iati', 'worldbank-procurement']) {
      assert.ok(getConnector(id), `missing connector ${id}`);
    }
  });

  it('reports readiness honestly — nothing is live yet', () => {
    const readiness = connectorReadiness();
    assert.equal(readiness.total, DATA_CONNECTORS.length);
    assert.equal(readiness.live + readiness.normaliserReady + readiness.declared, readiness.total);
    assert.deepEqual(liveConnectors(), [], 'no connector should claim to be live before ingestion exists');
  });
});

describe('stageFromOcdsTag', () => {
  it('maps OCDS tags onto the opportunity lifecycle', () => {
    assert.equal(stageFromOcdsTag(['planning']), 'planned');
    assert.equal(stageFromOcdsTag(['tender']), 'open');
    assert.equal(stageFromOcdsTag(['tender'], 'planned'), 'upcoming');
    assert.equal(stageFromOcdsTag(['award']), 'awarded');
    assert.equal(stageFromOcdsTag(['contract']), 'implementing');
  });

  it('treats the latest stage in a compound release as authoritative', () => {
    assert.equal(stageFromOcdsTag(['tender', 'award', 'contract']), 'implementing');
  });

  it('falls back to planned for an unrecognised release', () => {
    assert.equal(stageFromOcdsTag(undefined), 'planned');
    assert.equal(stageFromOcdsTag([]), 'planned');
  });
});

describe('normaliseOcdsRelease', () => {
  const tender: OcdsRelease = {
    ocid: 'ocds-tz-0001',
    date: '2030-03-01',
    tag: ['tender'],
    buyer: { name: 'Ministry of Health' },
    tender: {
      title: 'Supply of essential medicines',
      value: { amount: 5_000_000_000, currency: 'TZS' },
      items: [{ classification: { scheme: 'UNSPSC', id: '51000000' } }],
    },
  };

  it('normalises a tender release', () => {
    const record = normaliseOcdsRelease(tender);
    assert.equal(record?.id, 'ocds-tz-0001');
    assert.equal(record?.stage, 'open');
    assert.equal(record?.value, 5_000_000_000);
    assert.equal(record?.currency, 'TZS');
    assert.equal(record?.unspsc, '51000000');
    assert.equal(record?.provenance, 'official');
  });

  it('prefers the award value over the tender estimate', () => {
    const record = normaliseOcdsRelease({
      ...tender,
      tag: ['award'],
      awards: [
        { date: '2030-06-01', value: { amount: 4_200_000_000, currency: 'TZS' }, suppliers: [{ name: 'Supplier A' }] },
      ],
    });
    assert.equal(record?.value, 4_200_000_000, 'what was actually paid beats what was estimated');
    assert.equal(record?.supplier, 'Supplier A');
    assert.equal(record?.date, '2030-06-01');
  });

  it('resolves the buyer to a DiraOS institution when it can', () => {
    const record = normaliseOcdsRelease(tender, name => (name === 'Ministry of Health' ? 'moh' : undefined));
    assert.equal(record?.institutionId, 'moh');
  });

  it('leaves the institution unset rather than guessing', () => {
    assert.equal(normaliseOcdsRelease(tender, () => undefined)?.institutionId, undefined);
  });

  it('rejects a release with no identifier', () => {
    assert.equal(normaliseOcdsRelease({ ...tender, ocid: undefined }), null);
  });

  it('rejects a valueless release rather than counting it as zero', () => {
    // A zero-value record shrinks a market silently. Absent is safer.
    assert.equal(normaliseOcdsRelease({ ...tender, tender: { title: 'x' } }), null);
    assert.equal(normaliseOcdsRelease({ ...tender, tender: { value: { amount: 0 } } }), null);
  });

  it('falls back to the ocid when no title is published', () => {
    const record = normaliseOcdsRelease({ ...tender, tender: { value: { amount: 100 } } });
    assert.equal(record?.title, 'ocds-tz-0001');
  });
});

describe('normaliseComtradeRow', () => {
  it('normalises an import row', () => {
    const record = normaliseComtradeRow({
      cmdCode: '3917',
      reporterISO: 'TZA',
      partnerISO: 'CHN',
      flowCode: 'M',
      primaryValue: 250_000_000,
      refYear: 2029,
    });
    assert.equal(record?.flow, 'import');
    assert.equal(record?.valueUsd, 250_000_000);
    assert.equal(record?.provenance, 'official');
  });

  it('excludes the World aggregate, which would double-count every flow', () => {
    for (const partner of ['W00', 'WLD']) {
      assert.equal(
        normaliseComtradeRow({ cmdCode: '3917', partnerISO: partner, flowCode: 'M', primaryValue: 1 }),
        null,
      );
    }
  });

  it('rejects rows with no code, no value or an unknown flow', () => {
    assert.equal(normaliseComtradeRow({ partnerISO: 'CHN', flowCode: 'M', primaryValue: 1 }), null);
    assert.equal(normaliseComtradeRow({ cmdCode: '3917', partnerISO: 'CHN', flowCode: 'M' }), null);
    assert.equal(normaliseComtradeRow({ cmdCode: '3917', partnerISO: 'CHN', flowCode: 'Z', primaryValue: 1 }), null);
    assert.equal(normaliseComtradeRow({ cmdCode: '3917', partnerISO: 'CHN', flowCode: 'M', primaryValue: -5 }), null);
  });
});

describe('aggregateTrade', () => {
  it('splits imports from exports', () => {
    const totals = aggregateTrade([
      { hs: '3917', reporter: 'TZA', partner: 'CHN', flow: 'import', valueUsd: 200, year: 2029, provenance: 'official' },
      { hs: '3917', reporter: 'TZA', partner: 'IND', flow: 'import', valueUsd: 50, year: 2029, provenance: 'official' },
      { hs: '3917', reporter: 'TZA', partner: 'KEN', flow: 'export', valueUsd: 30, year: 2029, provenance: 'official' },
    ]);
    assert.equal(totals.imports, 250);
    assert.equal(totals.exports, 30);
  });

  it('returns zeros for no records', () => {
    assert.deepEqual(aggregateTrade([]), { imports: 0, exports: 0 });
  });
});

describe('aggregateProcurement', () => {
  const record = (over: Partial<ProcurementRecord>): ProcurementRecord => ({
    id: 'x',
    title: 't',
    buyer: 'b',
    value: 100,
    currency: 'TZS',
    stage: 'open',
    date: '2030-01-01',
    provenance: 'official',
    ...over,
  });

  it('separates what has been won from what can still be won', () => {
    const result = aggregateProcurement([
      record({ id: 'a', stage: 'awarded', value: 240, supplier: 'A' }),
      record({ id: 'b', stage: 'implementing', value: 150, supplier: 'B' }),
      record({ id: 'c', stage: 'open', value: 200 }),
      record({ id: 'd', stage: 'upcoming', value: 100 }),
    ]);

    assert.equal(result.awardedUsd, 390);
    assert.equal(result.openUsd, 300);
  });

  it('ranks suppliers by value won', () => {
    const result = aggregateProcurement([
      record({ id: 'a', stage: 'awarded', value: 150, supplier: 'B' }),
      record({ id: 'b', stage: 'awarded', value: 240, supplier: 'A' }),
      record({ id: 'c', stage: 'awarded', value: 60, supplier: 'A' }),
    ]);

    assert.equal(result.supplierShares[0]?.supplier, 'A');
    assert.equal(result.supplierShares[0]?.awardedUsd, 300);
  });

  it('ignores awards with no named supplier for share analysis', () => {
    const result = aggregateProcurement([record({ stage: 'awarded', value: 100 })]);
    assert.equal(result.awardedUsd, 100);
    assert.deepEqual(result.supplierShares, []);
  });

  it('returns an empty position for no records', () => {
    assert.deepEqual(aggregateProcurement([]), { awardedUsd: 0, openUsd: 0, supplierShares: [] });
  });
});
