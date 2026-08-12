import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ask, classifyIntent, matchTarget, parseInvestmentCeiling } from '@/services/dira/copilot';
import { DIRA_TARGETS } from '@/config/dira/vision';
import type { DiraTarget } from '@/services/dira/types';

const NOW = '2035-06-15';

/** The real Vision targets, given observations so the engines have something to read. */
const targets: DiraTarget[] = DIRA_TARGETS.map(target => ({
  ...target,
  latest: {
    // Roughly a third of the way along each target's journey — behind the
    // required path by 2035, which is what makes the diagnosis paths testable.
    value: target.baseline.value + (target.targetValue - target.baseline.value) * 0.2,
    asOf: NOW,
    provenance: 'seed-estimate' as const,
  },
}));

describe('classifyIntent', () => {
  it('routes a "why" question to diagnosis', () => {
    assert.equal(classifyIntent('Why are we behind the formal employment target?'), 'target-diagnosis');
  });

  it('routes a "will we" question to probability', () => {
    assert.equal(classifyIntent('Will we reach the $1 trillion economy by 2050?'), 'target-probability');
  });

  it('routes an investment question to opportunities', () => {
    assert.equal(classifyIntent('Find the five highest-potential investments in Tanzania'), 'find-opportunities');
  });

  it('routes a regional question to region need', () => {
    assert.equal(classifyIntent('Which regions need cold storage most?'), 'region-need');
  });

  it('routes a risk question to risks', () => {
    assert.equal(classifyIntent('What are the biggest risks right now?'), 'risks');
  });

  it('admits when it does not recognise a question', () => {
    assert.equal(classifyIntent('banana helicopter'), 'unknown');
  });
});

describe('matchTarget', () => {
  it('finds a target from a partial phrase', () => {
    assert.equal(matchTarget('why are we behind on formal employment', DIRA_TARGETS)?.id, 'formal-employment');
  });

  it('finds a target from its distinctive word', () => {
    assert.equal(matchTarget('what about life expectancy', DIRA_TARGETS)?.id, 'life-expectancy');
  });

  it('returns nothing when no target is mentioned', () => {
    assert.equal(matchTarget('tell me about bananas', DIRA_TARGETS), undefined);
  });
});

describe('parseInvestmentCeiling', () => {
  it('parses millions and billions', () => {
    assert.equal(parseInvestmentCeiling('opportunities under $50 million'), 50_000_000);
    assert.equal(parseInvestmentCeiling('show opportunities below $1.5 billion'), 1_500_000_000);
    assert.equal(parseInvestmentCeiling('less than 20m'), 20_000_000);
  });

  it('handles thousands separators', () => {
    assert.equal(parseInvestmentCeiling('under $1,200 million'), 1_200_000_000);
  });

  it('returns nothing when no ceiling is stated', () => {
    assert.equal(parseInvestmentCeiling('show me opportunities'), undefined);
  });
});

describe('ask', () => {
  it('diagnoses a lagging target with causes and recommendations', () => {
    const answer = ask('Why are we behind the formal employment target?', targets, NOW);
    assert.equal(answer.intent, 'target-diagnosis');
    assert.deepEqual(answer.targetIds, ['formal-employment']);
    assert.ok(answer.details.length >= 2);
    assert.ok(answer.recommendations.length > 0);
    assert.match(answer.headline, /trajectory required for 2050/);
  });

  it('answers a probability question with the projection behind it', () => {
    const answer = ask('Will we reach the national economy size target?', targets, NOW);
    assert.equal(answer.intent, 'target-probability');
    assert.equal(answer.targetIds[0], 'gdp-total');
    assert.match(answer.headline, /% probability/);
  });

  it('returns ranked opportunities and honours a stated ceiling', () => {
    const answer = ask('Find the 3 best investment opportunities under $20 million', targets, NOW);
    assert.equal(answer.intent, 'find-opportunities');
    assert.ok((answer.opportunities?.length ?? 0) <= 3);
    for (const opportunity of answer.opportunities ?? []) {
      assert.ok(opportunity.investmentUsd <= 20_000_000);
    }
  });

  it('ranks regions by unmet need', () => {
    const answer = ask('Which regions need investment most?', targets, NOW);
    assert.equal(answer.intent, 'region-need');
    assert.ok(answer.details.length > 0);
    assert.match(answer.headline, /strongest unmet need/);
  });

  it('lists risks with their severity', () => {
    const answer = ask('What are the current risks?', targets, NOW);
    assert.equal(answer.intent, 'risks');
    assert.ok(answer.details.every(detail => /^\[(critical|high|medium)\]/.test(detail)));
  });

  it('falls back to overall status and says so when the question is not understood', () => {
    const answer = ask('banana helicopter', targets, NOW);
    assert.equal(answer.intent, 'vision-status');
    assert.ok(answer.details.some(detail => detail.includes('not recognised')));
  });

  it('falls back to overall status when a "why" question names no target', () => {
    const answer = ask('why is this happening', targets, NOW);
    assert.equal(answer.intent, 'vision-status');
    assert.ok(answer.details.some(detail => detail.includes('No specific Dira 2050 target')));
  });

  it('always flags when an answer rests on modelled rather than official data', () => {
    const answer = ask('Why are we behind the formal employment target?', targets, NOW);
    assert.equal(answer.usesModelledData, true);
  });

  it('is deterministic — the same question returns the same answer', () => {
    const first = ask('Find the 5 best investment opportunities', targets, NOW);
    const second = ask('Find the 5 best investment opportunities', targets, NOW);
    assert.deepEqual(first.details, second.details);
    assert.deepEqual(first.headline, second.headline);
  });
});
