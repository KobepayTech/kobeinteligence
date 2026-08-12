import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearObservations,
  getObservation,
  getTargetsWithObservations,
  isUsingSeedData,
  loadSeedObservations,
  setObservation,
} from '@/services/dira/store';
import { DIRA_TARGETS } from '@/config/dira/vision';
import { assessVision } from '@/services/dira/trajectory';

describe('DiraOS observation store', () => {
  beforeEach(() => {
    clearObservations();
  });

  it('starts empty, so nothing is measured until it is fed', () => {
    assert.equal(isUsingSeedData(), false);
    for (const target of getTargetsWithObservations()) {
      assert.equal(target.latest, undefined);
    }
  });

  it('leaves every target unassessable until observations exist', () => {
    const vision = assessVision(getTargetsWithObservations(), '2030-01-01');
    assert.equal(vision.status, 'no-data');
    assert.equal(vision.counts['no-data'], DIRA_TARGETS.length);
  });

  it('records and returns an observation', () => {
    setObservation('gdp-total', { value: 1e11, asOf: '2030-01-01', provenance: 'official' });
    assert.equal(getObservation('gdp-total')?.value, 1e11);

    const target = getTargetsWithObservations().find(candidate => candidate.id === 'gdp-total');
    assert.equal(target?.latest?.value, 1e11);
  });

  it('flags seed data loudly, so placeholders cannot pass as statistics', () => {
    loadSeedObservations();
    assert.equal(isUsingSeedData(), true);
    for (const target of getTargetsWithObservations()) {
      assert.equal(target.latest?.provenance, 'seed-estimate');
      assert.match(target.latest?.source ?? '', /not an official statistic/);
    }
  });

  it('never overwrites a real observation with a seed placeholder', () => {
    setObservation('gdp-total', { value: 1e11, asOf: '2030-01-01', provenance: 'official' });
    loadSeedObservations();

    const gdp = getObservation('gdp-total');
    assert.equal(gdp?.provenance, 'official');
    assert.equal(gdp?.value, 1e11);
  });

  it('makes every target assessable once seeded', () => {
    loadSeedObservations();
    const vision = assessVision(getTargetsWithObservations(), '2030-06-30');
    assert.equal(vision.counts['no-data'], 0);
    assert.ok(vision.overallProgressPct > 0);
    // Seed data is entirely modelled, and the aggregate must say so.
    assert.equal(vision.modelledShare, 1);
  });

  it('produces a mixed picture rather than uniformly on- or off-track', () => {
    // Seed values are chosen to exercise every branch of the engines; if they
    // ever collapse to one status the panels stop being a meaningful demo.
    loadSeedObservations();
    const vision = assessVision(getTargetsWithObservations(), '2030-06-30');
    const distinct = Object.entries(vision.counts).filter(([, count]) => count > 0).length;
    assert.ok(distinct >= 2, 'seed data should produce more than one status');
  });

  it('clears back to empty', () => {
    loadSeedObservations();
    clearObservations();
    assert.equal(isUsingSeedData(), false);
    assert.equal(getObservation('gdp-total'), undefined);
  });
});
