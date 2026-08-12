/**
 * DiraOS TRACK engine — nowcasting.
 *
 * Most Dira 2050 targets sit on statistics that Tanzania cannot publish
 * monthly. GDP, poverty and life expectancy arrive quarterly at best, often
 * annually, and always with a lag. A monthly national dashboard that waits for
 * them is a dashboard that is always reporting last year.
 *
 * So DiraOS carries two numbers for every target: the latest **official**
 * measurement, and a **nowcast** built from higher-frequency proxies — tax
 * collections, electricity consumption, port throughput, mobile money volumes.
 * The two are never merged. The UI shows both, and the nowcast always travels
 * with a confidence score and the list of proxies that produced it.
 */

import type { DiraTarget, NowcastProxy, Observation } from '@/services/dira/types';

/** Days after which an official anchor has decayed to its floor weight. */
const ANCHOR_DECAY_DAYS = 730;
/** Lowest confidence multiplier a very old anchor can contribute. */
const MIN_ANCHOR_FACTOR = 0.3;
/** Lowest freshness multiplier a very stale proxy can contribute. */
const MIN_PROXY_FRESHNESS = 0.2;
/**
 * Scale for the disagreement penalty: a 5-percentage-point spread between what
 * different proxies imply halves the confidence.
 */
const DISPERSION_SCALE = 0.05;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** A higher-frequency observation feeding a nowcast. */
export interface ProxyReading {
  proxyId: string;
  /**
   * Fractional change in the proxy since the official anchor was measured.
   * 0.08 means the proxy is 8% higher than it was at the anchor date.
   */
  changeSinceAnchor: number;
  /** ISO date of the proxy reading. */
  asOf: string;
}

/** What one proxy contributed to a nowcast, for explainability. */
export interface ProxyContribution {
  proxyId: string;
  label: string;
  changeSinceAnchor: number;
  elasticity: number;
  /** Change in the target indicator implied by this proxy alone. */
  impliedChange: number;
  /** Share of the nowcast this proxy carried, after freshness discounting. */
  effectiveWeight: number;
  /** Staleness discount applied, 0..1. */
  freshness: number;
  /** effectiveWeight × impliedChange — this proxy's share of the movement. */
  contribution: number;
}

export interface NowcastResult {
  targetId: string;
  /** True when enough proxies reported to produce an estimate. */
  available: boolean;
  /** The official measurement the nowcast extrapolates from. */
  anchor: Observation;
  /** The model estimate. Equals the anchor when `available` is false. */
  nowcast: Observation;
  /** Fractional change from anchor to nowcast. */
  impliedChange: number;
  /** Share of the target's proxy weight that reported, 0..1. */
  coverage: number;
  /** Every proxy that reported, strongest contribution first. */
  contributions: ProxyContribution[];
}

/**
 * Freshness discount for a proxy reading.
 *
 * A proxy is at full weight until it passes its own publication lag, then
 * decays linearly, bottoming out at {@link MIN_PROXY_FRESHNESS} once it is
 * three lag-periods stale.
 */
export function proxyFreshness(proxy: NowcastProxy, readingDate: string, asOf: string): number {
  const ageDays = (Date.parse(asOf) - Date.parse(readingDate)) / MS_PER_DAY;
  if (!Number.isFinite(ageDays)) return MIN_PROXY_FRESHNESS;

  const overdue = ageDays - proxy.publicationLagDays;
  if (overdue <= 0) return 1;

  const decayWindow = Math.max(1, proxy.publicationLagDays * 3);
  return Math.max(MIN_PROXY_FRESHNESS, 1 - overdue / decayWindow);
}

/** Confidence penalty from an ageing official anchor. */
function anchorFactor(anchor: Observation, asOf: string): number {
  const ageDays = (Date.parse(asOf) - Date.parse(anchor.asOf)) / MS_PER_DAY;
  if (!Number.isFinite(ageDays) || ageDays <= 0) return 1;
  return Math.max(MIN_ANCHOR_FACTOR, 1 - ageDays / ANCHOR_DECAY_DAYS);
}

/** Weighted standard deviation of what the proxies each imply. */
function impliedDispersion(contributions: ProxyContribution[]): number {
  if (contributions.length < 2) return 0;

  const totalWeight = contributions.reduce((sum, c) => sum + c.effectiveWeight, 0);
  if (totalWeight <= 0) return 0;

  const mean = contributions.reduce((sum, c) => sum + c.effectiveWeight * c.impliedChange, 0) / totalWeight;
  const variance =
    contributions.reduce((sum, c) => sum + c.effectiveWeight * (c.impliedChange - mean) ** 2, 0) / totalWeight;

  return Math.sqrt(Math.max(0, variance));
}

/**
 * Produce a nowcast for one target.
 *
 * The estimate is the anchor moved by a freshness-weighted blend of what each
 * proxy implies: a proxy that rose 10% with an elasticity of 0.8 implies the
 * target rose 8%. Confidence multiplies four independent penalties — how much
 * of the proxy set reported, how fresh those readings are, how much the proxies
 * agree with each other, and how old the official anchor is.
 */
export function nowcastTarget(
  target: DiraTarget,
  anchor: Observation,
  readings: ProxyReading[],
  asOf: string = new Date().toISOString(),
): NowcastResult {
  const readingById = new Map(readings.map(reading => [reading.proxyId, reading]));
  const totalDeclaredWeight = target.nowcastProxies.reduce((sum, proxy) => sum + proxy.weight, 0);

  const raw: Array<{ proxy: NowcastProxy; reading: ProxyReading; freshness: number; weight: number }> = [];
  for (const proxy of target.nowcastProxies) {
    const reading = readingById.get(proxy.id);
    if (!reading) continue;
    const freshness = proxyFreshness(proxy, reading.asOf, asOf);
    raw.push({ proxy, reading, freshness, weight: proxy.weight * freshness });
  }

  const totalEffectiveWeight = raw.reduce((sum, entry) => sum + entry.weight, 0);

  if (raw.length === 0 || totalEffectiveWeight <= 0 || totalDeclaredWeight <= 0) {
    return {
      targetId: target.id,
      available: false,
      anchor,
      nowcast: anchor,
      impliedChange: 0,
      coverage: 0,
      contributions: [],
    };
  }

  const contributions: ProxyContribution[] = raw.map(entry => {
    const impliedChange = entry.proxy.elasticity * entry.reading.changeSinceAnchor;
    const effectiveWeight = entry.weight / totalEffectiveWeight;
    return {
      proxyId: entry.proxy.id,
      label: entry.proxy.label,
      changeSinceAnchor: entry.reading.changeSinceAnchor,
      elasticity: entry.proxy.elasticity,
      impliedChange,
      effectiveWeight,
      freshness: entry.freshness,
      contribution: effectiveWeight * impliedChange,
    };
  });

  const impliedChange = contributions.reduce((sum, c) => sum + c.contribution, 0);

  const reportedDeclaredWeight = raw.reduce((sum, entry) => sum + entry.proxy.weight, 0);
  const coverage = reportedDeclaredWeight / totalDeclaredWeight;
  const weightedFreshness = raw.reduce((sum, entry) => sum + entry.proxy.weight * entry.freshness, 0) / reportedDeclaredWeight;
  const dispersionPenalty = 1 / (1 + impliedDispersion(contributions) / DISPERSION_SCALE);
  const confidence = Math.min(
    0.99,
    Math.max(0.05, coverage * weightedFreshness * dispersionPenalty * anchorFactor(anchor, asOf)),
  );

  contributions.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));

  return {
    targetId: target.id,
    available: true,
    anchor,
    nowcast: {
      value: anchor.value * (1 + impliedChange),
      asOf,
      provenance: 'nowcast',
      source: 'DiraOS nowcast model',
      confidence,
    },
    impliedChange,
    coverage,
    contributions,
  };
}

/**
 * Choose which observation a dashboard should lead with.
 *
 * The nowcast wins only when it is both confident and genuinely more current
 * than the official release; otherwise the official number stands. This keeps
 * a low-confidence model estimate from displacing a real measurement.
 */
export function preferredObservation(result: NowcastResult, minConfidence = 0.5): Observation {
  if (!result.available) return result.anchor;
  if ((result.nowcast.confidence ?? 0) < minConfidence) return result.anchor;
  if (Date.parse(result.nowcast.asOf) <= Date.parse(result.anchor.asOf)) return result.anchor;
  return result.nowcast;
}
