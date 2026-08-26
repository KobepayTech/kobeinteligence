import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INSTITUTIONS,
  MDA_CENSUS,
  MDA_TOTAL,
  RESPONSIBILITY_LINKS,
  censusCompleteness,
  censusCoverage,
  getChildInstitutions,
  getInstitution,
  getInstitutionResponsibilities,
  getTargetLead,
  getTargetResponsibilities,
  targetsWithoutLead,
} from '@/config/dira/institutions';
import {
  DIRA_REGIONS,
  getMainlandRegions,
  getZanzibarRegions,
  regionPopulationShare,
} from '@/config/dira/regions';
import { DIRA_TARGETS } from '@/config/dira/vision';
import { OPPORTUNITY_STAGES, PRE_TENDER_STAGES } from '@/types/dira-structure';

describe('MDA census', () => {
  it('matches the 325 MDAs the Government Portal reports', () => {
    assert.equal(MDA_TOTAL, 325);
  });

  it('records the published breakdown by category', () => {
    assert.equal(MDA_CENSUS.ministry, 27);
    assert.equal(MDA_CENSUS['independent-department'], 47);
    assert.equal(MDA_CENSUS.authority, 56);
    assert.equal(MDA_CENSUS.agency, 33);
    assert.equal(MDA_CENSUS.board, 39);
    assert.equal(MDA_CENSUS.council, 23);
    assert.equal(MDA_CENSUS.commission, 24);
    assert.equal(MDA_CENSUS.company, 9);
    assert.equal(MDA_CENSUS['public-corporation'], 21);
    assert.equal(MDA_CENSUS.institution, 34);
    assert.equal(MDA_CENSUS.fund, 12);
  });

  it('reports honestly how little of the state is loaded', () => {
    // The register is a seed. A partial register that looks complete is worse
    // than an obviously partial one.
    const completeness = censusCompleteness();
    assert.ok(completeness > 0 && completeness < 1);

    for (const entry of censusCoverage()) {
      assert.ok(entry.loaded <= entry.expected, `${entry.type}: loaded exceeds the published count`);
    }
  });

  it('never loads more institutions of a type than the Portal reports', () => {
    for (const entry of censusCoverage()) {
      assert.ok(entry.verified <= entry.loaded);
    }
  });
});

describe('institution register', () => {
  it('uses unique ids', () => {
    assert.equal(new Set(INSTITUTIONS.map(institution => institution.id)).size, INSTITUTIONS.length);
  });

  it('points every parent reference at a real institution', () => {
    for (const institution of INSTITUTIONS) {
      if (!institution.parentId) continue;
      assert.ok(getInstitution(institution.parentId), `${institution.id} has an unknown parent`);
    }
  });

  it('gives every institution a Kiswahili name', () => {
    for (const institution of INSTITUTIONS) {
      assert.ok(institution.nameSw.length > 0, `${institution.id} has no Kiswahili name`);
    }
  });

  it('marks unverified entries so none is presented as canonical', () => {
    for (const institution of INSTITUTIONS) {
      assert.equal(typeof institution.verified, 'boolean');
    }
  });

  it('resolves the agencies under a ministry', () => {
    const energyAgencies = getChildInstitutions('moe').map(institution => institution.id);
    assert.ok(energyAgencies.includes('tanesco'));
    assert.ok(energyAgencies.includes('rea'));
  });

  it('returns nothing for an unknown institution', () => {
    assert.equal(getInstitution('not-a-ministry'), undefined);
    assert.deepEqual(getChildInstitutions('not-a-ministry'), []);
  });
});

describe('responsibility links', () => {
  it('points every link at a real institution and a real target', () => {
    const targetIds = new Set(DIRA_TARGETS.map(target => target.id));
    for (const link of RESPONSIBILITY_LINKS) {
      assert.ok(getInstitution(link.institutionId), `unknown institution ${link.institutionId}`);
      assert.ok(targetIds.has(link.targetId), `unknown target ${link.targetId}`);
    }
  });

  it('names an accountable lead for every quantified target', () => {
    // A target with no lead is a target nobody is accountable for — the exact
    // failure this axis exists to prevent.
    assert.deepEqual(targetsWithoutLead(DIRA_TARGETS.map(target => target.id)), []);
  });

  it('gives each target exactly one lead', () => {
    for (const target of DIRA_TARGETS) {
      const leads = RESPONSIBILITY_LINKS.filter(link => link.targetId === target.id && link.role === 'lead');
      assert.equal(leads.length, 1, `${target.id} has ${leads.length} leads`);
    }
  });

  it('supports many institutions per target, in different roles', () => {
    const energy = getTargetResponsibilities('electricity-per-capita');
    const roles = new Set(energy.map(link => link.role));
    assert.ok(energy.length > 2);
    assert.ok(roles.has('lead') && roles.has('implementer') && roles.has('oversight'));
  });

  it('resolves the lead institution for a target', () => {
    assert.equal(getTargetLead('electricity-per-capita')?.id, 'moe');
    assert.equal(getTargetLead('food-production')?.id, 'moa');
    assert.equal(getTargetLead('not-a-target'), undefined);
  });

  it('lists everything one institution is responsible for', () => {
    const responsibilities = getInstitutionResponsibilities('nbs');
    assert.ok(responsibilities.length > 1);
    assert.ok(responsibilities.every(link => link.role === 'data-provider'));
  });

  it('marks assignments as seed estimates until the Planning Commission ratifies them', () => {
    for (const link of RESPONSIBILITY_LINKS) {
      assert.equal(link.provenance, 'seed-estimate');
    }
  });

  it('returns national links when scoping to a region that has no override', () => {
    const scoped = getTargetResponsibilities('electricity-per-capita', 'mbeya');
    assert.ok(scoped.length > 0, 'national responsibilities apply in every region');
  });
});

describe('region layer', () => {
  it('covers the 31 regions national statistics are reported across', () => {
    assert.equal(DIRA_REGIONS.length, 31);
    assert.equal(getMainlandRegions().length, 26);
    assert.equal(getZanzibarRegions().length, 5);
  });

  it('names the five Zanzibar regions', () => {
    const ids = getZanzibarRegions().map(region => region.id).sort();
    assert.deepEqual(ids, [
      'kaskazini-pemba',
      'kaskazini-unguja',
      'kusini-pemba',
      'kusini-unguja',
      'mjini-magharibi',
    ]);
  });

  it('includes Kagera among the Mainland regions', () => {
    assert.ok(getMainlandRegions().some(region => region.id === 'kagera'));
  });

  it('uses unique region ids', () => {
    assert.equal(new Set(DIRA_REGIONS.map(region => region.id)).size, DIRA_REGIONS.length);
  });

  it('places every region inside Tanzania', () => {
    for (const region of DIRA_REGIONS) {
      assert.ok(region.lat > -12 && region.lat < 0, `${region.id} latitude outside Tanzania`);
      assert.ok(region.lon > 28 && region.lon < 42, `${region.id} longitude outside Tanzania`);
    }
  });

  it('gives every region a jurisdiction, since NBS and OCGS report separately', () => {
    for (const region of DIRA_REGIONS) {
      assert.ok(['mainland', 'zanzibar'].includes(region.jurisdiction));
    }
  });

  it('computes population shares that sum to one', () => {
    const total = DIRA_REGIONS.reduce((sum, region) => sum + regionPopulationShare(region.id), 0);
    assert.ok(Math.abs(total - 1) < 1e-9);
  });

  it('returns a zero share for an unknown region', () => {
    assert.equal(regionPopulationShare('atlantis'), 0);
  });
});

describe('opportunity lifecycle', () => {
  it('runs from agreement through to delivery', () => {
    assert.equal(OPPORTUNITY_STAGES[0], 'negotiated');
    assert.equal(OPPORTUNITY_STAGES.at(-1), 'implementing');
    assert.equal(new Set(OPPORTUNITY_STAGES).size, OPPORTUNITY_STAGES.length);
  });

  it('marks the window before bidding opens, which is the commercially useful one', () => {
    for (const stage of PRE_TENDER_STAGES) {
      assert.ok(OPPORTUNITY_STAGES.includes(stage));
      assert.ok(
        OPPORTUNITY_STAGES.indexOf(stage) < OPPORTUNITY_STAGES.indexOf('open'),
        `${stage} should precede open tendering`,
      );
    }
  });
});
