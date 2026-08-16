import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRehearsalBriefs,
  describeIntervention,
  keywordClassifier,
  summarisePosts,
  type SimulatedPost,
} from '@/services/dira/mirofish-client';

const CONTEXT = {
  nodeId: 'agroprocessing.capacity',
  intervention: 'Cold chain expansion',
  agentCount: 120,
  rounds: 30,
};

function post(content: string, agentId = 0): SimulatedPost {
  return { agentId, content };
}

/** Explicit classifier so aggregation is tested without any language model. */
const explicit = (
  spec: Record<string, { onTopic: boolean; supports: boolean; opposes: boolean; intendsToAdopt: boolean }>,
) => (entry: SimulatedPost) =>
  spec[entry.content] ?? { onTopic: false, supports: false, opposes: false, intendsToAdopt: false };

describe('describeIntervention', () => {
  it('states a lever in terms a simulated citizen would react to', () => {
    const text = describeIntervention({ nodeId: 'energy.generation', change: 0.25 });
    assert.match(text, /Installed generation capacity/);
    assert.match(text, /increases/);
    assert.match(text, /25%/);
    assert.doesNotMatch(text, /energy\.generation/, 'node ids should not leak into the brief');
  });

  it('describes a cut as a decrease', () => {
    assert.match(describeIntervention({ nodeId: 'energy.generation', change: -0.4 }), /decreases/);
  });

  it('scales its language with the size of the change', () => {
    assert.match(describeIntervention({ nodeId: 'energy.generation', change: 1.2 }), /dramatically/);
    assert.match(describeIntervention({ nodeId: 'energy.generation', change: 0.05 }), /slightly/);
  });

  it('falls back to the node id for an unknown node', () => {
    assert.match(describeIntervention({ nodeId: 'not.a.node', change: 0.1 }), /not\.a\.node/);
  });
});

describe('buildRehearsalBriefs', () => {
  it('produces one brief per lever, each asking about adoption', () => {
    const briefs = buildRehearsalBriefs([
      { nodeId: 'energy.generation', change: 0.25 },
      { nodeId: 'agriculture.productivity', change: 0.3 },
    ]);

    assert.equal(briefs.length, 2);
    assert.equal(briefs[0]?.nodeId, 'energy.generation');
    for (const brief of briefs) {
      assert.match(brief.prompt, /support or oppose/);
      assert.match(brief.prompt, /intend to use, adopt or take part/);
    }
  });
});

describe('summarisePosts', () => {
  it('returns a zeroed signal when nothing was posted', () => {
    const result = summarisePosts([], keywordClassifier(['cold']), CONTEXT);
    assert.equal(result.salience, 0);
    assert.equal(result.adoptionIntentShare, 0);
    assert.equal(result.provenance, 'simulated');
  });

  it('returns a zeroed signal when nothing was on topic', () => {
    const result = summarisePosts([post('the weather is nice')], keywordClassifier(['cold storage']), CONTEXT);
    assert.equal(result.salience, 0);
    assert.equal(result.supportShare, 0);
  });

  it('computes shares over on-topic posts, not over everything', () => {
    // Two on-topic posts, both supportive, plus three off-topic ones. Support
    // is 100% of the conversation that happened, with salience carrying the
    // fact that most agents were talking about something else.
    const spec = {
      a: { onTopic: true, supports: true, opposes: false, intendsToAdopt: true },
      b: { onTopic: true, supports: true, opposes: false, intendsToAdopt: false },
      c: { onTopic: false, supports: false, opposes: false, intendsToAdopt: false },
      d: { onTopic: false, supports: false, opposes: false, intendsToAdopt: false },
      e: { onTopic: false, supports: false, opposes: false, intendsToAdopt: false },
    };
    const result = summarisePosts(
      ['a', 'b', 'c', 'd', 'e'].map(content => post(content)),
      explicit(spec),
      CONTEXT,
    );

    assert.equal(result.supportShare, 1, 'everyone who engaged was supportive');
    assert.equal(result.adoptionIntentShare, 0.5);
    assert.ok(Math.abs(result.salience - 0.4) < 1e-9, 'salience should carry the indifference');
  });

  it('does not read indifference as opposition', () => {
    const spec = {
      a: { onTopic: true, supports: true, opposes: false, intendsToAdopt: true },
      b: { onTopic: false, supports: false, opposes: false, intendsToAdopt: false },
    };
    const result = summarisePosts([post('a'), post('b')], explicit(spec), CONTEXT);
    assert.equal(result.oppositionShare, 0);
  });

  it('peaks polarisation on an even split and bottoms it on consensus', () => {
    const split = summarisePosts(
      [post('a'), post('b')],
      explicit({
        a: { onTopic: true, supports: true, opposes: false, intendsToAdopt: false },
        b: { onTopic: true, supports: false, opposes: true, intendsToAdopt: false },
      }),
      CONTEXT,
    );
    const consensus = summarisePosts(
      [post('a'), post('b')],
      explicit({
        a: { onTopic: true, supports: true, opposes: false, intendsToAdopt: false },
        b: { onTopic: true, supports: true, opposes: false, intendsToAdopt: false },
      }),
      CONTEXT,
    );

    assert.ok(Math.abs(split.polarisation - 1) < 1e-9);
    assert.equal(consensus.polarisation, 0);
  });

  it('keeps every share inside 0..1', () => {
    const result = summarisePosts(
      [post('support'), post('oppose'), post('I will use it')],
      keywordClassifier([]),
      CONTEXT,
    );
    for (const value of [result.supportShare, result.oppositionShare, result.adoptionIntentShare, result.salience, result.polarisation]) {
      assert.ok(value >= 0 && value <= 1);
    }
  });

  it('carries context and provenance through', () => {
    const result = summarisePosts([post('x')], keywordClassifier([]), { ...CONTEXT, simulationId: 'sim_9' });
    assert.equal(result.nodeId, 'agroprocessing.capacity');
    assert.equal(result.agentCount, 120);
    assert.equal(result.rounds, 30);
    assert.equal(result.simulationId, 'sim_9');
    assert.equal(result.provenance, 'simulated');
  });
});

describe('keywordClassifier', () => {
  it('treats every post as on topic when no terms are given', () => {
    assert.equal(keywordClassifier([])(post('anything at all')).onTopic, true);
  });

  it('filters to posts mentioning a topic term', () => {
    const classify = keywordClassifier(['cold storage']);
    assert.equal(classify(post('the cold storage plant is welcome')).onTopic, true);
    assert.equal(classify(post('football was good last night')).onTopic, false);
  });

  it('detects support, opposition and adoption intent independently', () => {
    const classify = keywordClassifier([]);
    const verdict = classify(post('I support this and I will use it'));
    assert.equal(verdict.supports, true);
    assert.equal(verdict.intendsToAdopt, true);
    assert.equal(verdict.opposes, false);
  });

  it('separates approving of a thing from intending to use it', () => {
    // The exact case the behavioural layer exists to catch.
    const verdict = keywordClassifier([])(post('This is good for the country, but it is not for me'));
    assert.equal(verdict.supports, true);
    assert.equal(verdict.intendsToAdopt, false);
  });

  it('handles an empty post without throwing', () => {
    assert.equal(keywordClassifier(['x'])(post('')).onTopic, false);
  });
});
