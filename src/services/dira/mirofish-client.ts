/**
 * Transport between DiraOS and the vendored MiroFish agent-simulation service
 * (`mirofish/`, upstream 666ghj/MiroFish, AGPL-3.0).
 *
 * MiroFish is a Python Flask service, so the integration is over HTTP rather
 * than by import. That is deliberate: nothing in `src/` depends on the vendored
 * tree, so pulling upstream changes cannot break the TypeScript build.
 *
 * ## Optional by design
 *
 * DiraOS runs fine without MiroFish. Every call here degrades to "no
 * behavioural signal available", and the behavioural layer falls back to a
 * neutral realisation of 1.0. A missing rehearsal must never read as a
 * negative one.
 *
 * ## What is and is not done here
 *
 * This module handles transport, the DiraOS-scenario-to-rehearsal translation,
 * and the aggregation of raw agent output into a {@link BehaviouralSignal}.
 *
 * It deliberately does **not** classify sentiment itself. Deciding whether a
 * simulated post expresses support, opposition or an intention to adopt is a
 * language task; it is injected as {@link PostClassifier} so the aggregation
 * stays pure and testable, and so the choice of classifier (MiroFish's own
 * report agent, a local model, a human-labelled sample) stays the caller's.
 */

import type { BehaviouralSignal } from '@/types/dira-behaviour';
import type { SimulationLever } from '@/services/dira/simulator';
import { getTwinNode } from '@/config/dira/twin';

/** Where the MiroFish service lives. */
export function getMiroFishBaseUrl(): string {
  // Read the key directly rather than optional-chaining `import.meta.env`:
  // optional chaining stops Vite inlining the single key and can leave the
  // whole env object in the browser bundle. The try/catch covers node:test,
  // where `import.meta.env` is undefined.
  try {
    return import.meta.env.VITE_MIROFISH_BASE_URL || 'http://localhost:5001';
  } catch {
    return 'http://localhost:5001';
  }
}

/** MiroFish wraps every response in a success envelope. */
interface MiroFishEnvelope<T> {
  success: boolean;
  data?: T;
  error?: string;
}

/** A post produced by a simulated agent. */
export interface SimulatedPost {
  agentId: number;
  content: string;
  platform?: string;
  round?: number;
}

/** Run status reported by the simulator. */
export interface SimulationRunStatus {
  simulationId: string;
  status: string;
  currentRound: number;
  maxRounds: number;
  agentCount: number;
}

/** Thrown when the service is unreachable or returns an error envelope. */
export class MiroFishUnavailableError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'MiroFishUnavailableError';
  }
}

/**
 * How a caller classifies one simulated post.
 *
 * Returns independent flags rather than a single label because a post can
 * simultaneously express support and an intention to adopt — or support the
 * goal while refusing to participate, which is precisely the case the
 * behavioural layer exists to catch.
 */
export type PostClassifier = (post: SimulatedPost) => {
  supports: boolean;
  opposes: boolean;
  intendsToAdopt: boolean;
  /** True when the post is about the rehearsed intervention at all. */
  onTopic: boolean;
};

async function request<T>(path: string, init?: RequestInit, signal?: AbortSignal): Promise<T> {
  const url = `${getMiroFishBaseUrl().replace(/\/$/, '')}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      signal: signal ?? init?.signal ?? null,
      headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch (error) {
    throw new MiroFishUnavailableError(`MiroFish unreachable at ${url}`, error);
  }

  if (!response.ok) {
    throw new MiroFishUnavailableError(`MiroFish returned ${response.status} for ${path}`);
  }

  const envelope = (await response.json()) as MiroFishEnvelope<T>;
  if (!envelope.success || envelope.data === undefined) {
    throw new MiroFishUnavailableError(envelope.error ?? `MiroFish reported failure for ${path}`);
  }
  return envelope.data;
}

/** True when the service is up. Never throws — this is a probe. */
export async function isMiroFishAvailable(signal?: AbortSignal): Promise<boolean> {
  try {
    await request<unknown>('/api/simulation/list', { method: 'GET' }, signal);
    return true;
  } catch {
    return false;
  }
}

/**
 * Turn a DiraOS lever into the natural-language brief MiroFish rehearses.
 *
 * MiroFish takes seed material and a prediction requirement in prose, so the
 * bridge's job is to state the intervention in terms a simulated citizen would
 * actually react to — "electricity supply rises by a quarter", not
 * "energy.generation +0.25".
 */
export function describeIntervention(lever: SimulationLever): string {
  const node = getTwinNode(lever.nodeId);
  const label = node?.label ?? lever.nodeId;
  const magnitude = Math.abs(lever.change * 100);
  const direction = lever.change >= 0 ? 'increases' : 'decreases';

  const scale =
    magnitude >= 75 ? 'dramatically' : magnitude >= 30 ? 'substantially' : magnitude >= 10 ? 'noticeably' : 'slightly';

  return (
    `${label} ${direction} ${scale} — by about ${magnitude.toFixed(0)}% — across Tanzania over the coming years, ` +
    `as part of delivering the National Development Vision 2050.`
  );
}

/** The brief handed to MiroFish for one lever. */
export interface RehearsalBrief {
  nodeId: string;
  intervention: string;
  /** What the simulated population is asked to react to. */
  prompt: string;
}

/** Build the rehearsal briefs for a scenario's levers. */
export function buildRehearsalBriefs(levers: SimulationLever[]): RehearsalBrief[] {
  return levers.map(lever => {
    const intervention = describeIntervention(lever);
    return {
      nodeId: lever.nodeId,
      intervention,
      prompt:
        `${intervention}\n\n` +
        'How do people respond? State whether you support or oppose this, and whether you personally ' +
        'intend to use, adopt or take part in it.',
    };
  });
}

/**
 * Aggregate simulated posts into a behavioural signal.
 *
 * Shares are computed over **on-topic** posts only: a population that mostly
 * talked about something else has not endorsed or rejected the intervention,
 * and dividing by all posts would silently read that indifference as
 * opposition. Salience carries that information instead, where the behavioural
 * model can discount it explicitly.
 */
export function summarisePosts(
  posts: SimulatedPost[],
  classify: PostClassifier,
  context: {
    nodeId: string;
    intervention: string;
    agentCount: number;
    rounds: number;
    simulationId?: string;
  },
): BehaviouralSignal {
  const classified = posts.map(post => ({ post, verdict: classify(post) }));
  const onTopic = classified.filter(entry => entry.verdict.onTopic);

  const base: BehaviouralSignal = {
    nodeId: context.nodeId,
    intervention: context.intervention,
    agentCount: context.agentCount,
    rounds: context.rounds,
    supportShare: 0,
    oppositionShare: 0,
    adoptionIntentShare: 0,
    salience: 0,
    polarisation: 0,
    provenance: 'simulated',
    ...(context.simulationId !== undefined ? { simulationId: context.simulationId } : {}),
  };

  if (posts.length === 0 || onTopic.length === 0) return base;

  const share = (predicate: (verdict: ReturnType<PostClassifier>) => boolean): number =>
    onTopic.filter(entry => predicate(entry.verdict)).length / onTopic.length;

  const supportShare = share(verdict => verdict.supports);
  const oppositionShare = share(verdict => verdict.opposes);

  // Polarisation is highest when the population splits evenly into two camps
  // and lowest when it converges — so it peaks at a 50/50 support/opposition
  // split among those who took a side at all.
  const engaged = supportShare + oppositionShare;
  const polarisation = engaged > 0 ? (4 * supportShare * oppositionShare) / engaged ** 2 : 0;

  return {
    ...base,
    supportShare,
    oppositionShare,
    adoptionIntentShare: share(verdict => verdict.intendsToAdopt),
    salience: onTopic.length / posts.length,
    polarisation: Math.max(0, Math.min(1, polarisation)),
  };
}

/** Fetch the posts a completed simulation produced. */
export async function fetchSimulationPosts(
  simulationId: string,
  signal?: AbortSignal,
): Promise<SimulatedPost[]> {
  const data = await request<{ posts?: Array<{ agent_id?: number; content?: string; platform?: string; round?: number }> }>(
    `/api/simulation/${encodeURIComponent(simulationId)}/posts`,
    { method: 'GET' },
    signal,
  );

  return (data.posts ?? []).map(post => ({
    agentId: post.agent_id ?? -1,
    content: post.content ?? '',
    ...(post.platform !== undefined ? { platform: post.platform } : {}),
    ...(post.round !== undefined ? { round: post.round } : {}),
  }));
}

/** Fetch a simulation's run status. */
export async function fetchRunStatus(
  simulationId: string,
  signal?: AbortSignal,
): Promise<SimulationRunStatus> {
  const data = await request<{
    status?: string;
    current_round?: number;
    max_rounds?: number;
    agent_count?: number;
  }>(`/api/simulation/${encodeURIComponent(simulationId)}/run-status`, { method: 'GET' }, signal);

  return {
    simulationId,
    status: data.status ?? 'unknown',
    currentRound: data.current_round ?? 0,
    maxRounds: data.max_rounds ?? 0,
    agentCount: data.agent_count ?? 0,
  };
}

/**
 * Read a completed MiroFish run as a behavioural signal.
 *
 * Kept separate from starting a run because rehearsals are slow and expensive
 * — every agent turn is an LLM call — so in practice they are launched from an
 * operator workflow and read back later, not run inline on a dashboard refresh.
 */
export async function readBehaviouralSignal(
  simulationId: string,
  brief: RehearsalBrief,
  classify: PostClassifier,
  signal?: AbortSignal,
): Promise<BehaviouralSignal> {
  const [status, posts] = await Promise.all([
    fetchRunStatus(simulationId, signal),
    fetchSimulationPosts(simulationId, signal),
  ]);

  return summarisePosts(posts, classify, {
    nodeId: brief.nodeId,
    intervention: brief.intervention,
    agentCount: status.agentCount,
    rounds: status.currentRound,
    simulationId,
  });
}

/**
 * A keyword classifier, as a usable default and a worked example.
 *
 * Deliberately simple and honest about it: real deployments should replace this
 * with MiroFish's own report agent or a proper classifier. It exists so the
 * pipeline can be exercised end to end, and so tests have a deterministic
 * classifier that needs no model.
 */
export function keywordClassifier(topicTerms: string[]): PostClassifier {
  const support = /\b(support|agree|good|welcome|excellent|in favou?r|back this)\b/i;
  const oppose = /\b(oppose|against|bad|reject|protest|waste|corrupt|refuse)\b/i;
  const adopt = /\b(i will|we will|i'?ll|plan to|intend to|going to use|sign up|switch to|take part)\b/i;

  // Only blank entries are dropped. Discarding short terms here would silently
  // turn "filter to these topics" into "match everything", which reads a
  // population's indifference as full engagement — the opposite of the truth.
  const terms = topicTerms.map(term => term.trim().toLowerCase()).filter(term => term.length > 0);

  return (post: SimulatedPost) => {
    const text = post.content ?? '';
    const lower = text.toLowerCase();
    return {
      onTopic: terms.length === 0 || terms.some(term => lower.includes(term)),
      supports: support.test(text),
      opposes: oppose.test(text),
      intendsToAdopt: adopt.test(text),
    };
  };
}
