/**
 * Shared formatting for DiraOS panels.
 *
 * Kept in one place so a probability, a status colour or a shilling figure
 * reads identically on every screen — a national dashboard where the same
 * number is formatted two ways invites the wrong conclusion.
 */

import { escapeHtml, safeHtml, type SafeHtml } from '@/utils/sanitize';
import type { Provenance, TargetStatus } from '@/types/dira';

/** Status dot colours, shared by every panel. */
export const STATUS_CLASS: Record<TargetStatus, string> = {
  achieved: 'dira-status-achieved',
  'on-track': 'dira-status-on-track',
  'at-risk': 'dira-status-at-risk',
  'off-track': 'dira-status-off-track',
  'no-data': 'dira-status-no-data',
};

/** Short status labels. */
export const STATUS_LABEL: Record<TargetStatus, string> = {
  achieved: 'Achieved',
  'on-track': 'On track',
  'at-risk': 'At risk',
  'off-track': 'Off track',
  'no-data': 'No data',
};

/** Format a USD amount at a readable magnitude. */
export function formatUsd(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(value / 1e9).toFixed(1)}bn`;
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(1)}m`;
  if (abs >= 1e3) return `$${(value / 1e3).toFixed(0)}k`;
  return `$${value.toFixed(0)}`;
}

/** Format a TZS amount at a readable magnitude. */
export function formatTzs(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e12) return `TZS ${(value / 1e12).toFixed(1)}tn`;
  if (abs >= 1e9) return `TZS ${(value / 1e9).toFixed(1)}bn`;
  if (abs >= 1e6) return `TZS ${(value / 1e6).toFixed(1)}m`;
  return `TZS ${Math.round(value).toLocaleString('en-US')}`;
}

/** Format an indicator value according to its unit. */
export function formatValue(value: number, unit: string): string {
  if (unit === 'USD') return formatUsd(value);
  if (unit.includes('%')) return `${value.toFixed(1)}%`;
  if (unit.startsWith('USD per')) return `$${Math.round(value).toLocaleString('en-US')}`;
  if (Math.abs(value) >= 1000) return Math.round(value).toLocaleString('en-US');
  return value.toFixed(1);
}

/** Format a 0..1 probability as whole percentage points. */
export function formatProbability(probability: number): string {
  return `${Math.round(probability * 100)}%`;
}

/** Format a signed percentage-point delta with its direction marker. */
export function formatDeltaPp(value: number): string {
  const sign = value >= 0 ? '▲' : '▼';
  return `${sign} ${Math.abs(value).toFixed(1)}pp`;
}

/** CSS class for a signed value, so gains and losses read at a glance. */
export function deltaClass(value: number): string {
  if (value > 0.05) return 'dira-delta-up';
  if (value < -0.05) return 'dira-delta-down';
  return 'dira-delta-flat';
}

/** Human label for a provenance tag. */
export const PROVENANCE_LABEL: Record<Provenance, string> = {
  'dira-2050': 'Dira 2050',
  official: 'Official',
  'seed-estimate': 'Seed estimate',
  nowcast: 'Nowcast',
  simulated: 'Simulated',
};

/** A provenance chip. Non-official provenance is styled as a warning. */
export function provenanceChip(provenance: Provenance): SafeHtml {
  const isMeasured = provenance === 'official' || provenance === 'dira-2050';
  return safeHtml`<span class="dira-prov ${isMeasured ? 'dira-prov-measured' : 'dira-prov-modelled'}">${PROVENANCE_LABEL[provenance]}</span>`;
}

/**
 * A progress bar showing actual against required.
 *
 * The required marker is what makes this readable: a bar at 34% means nothing
 * until you can see whether 35% was expected by now.
 */
export function progressBar(actualPct: number, expectedPct: number): SafeHtml {
  const actual = Math.max(0, Math.min(100, actualPct));
  const expected = Math.max(0, Math.min(100, expectedPct));
  const behind = actual < expected - 0.5;

  return safeHtml`<div class="dira-bar" role="img" aria-label="${`${actual.toFixed(1)} percent complete against ${expected.toFixed(1)} percent required`}">
      <div class="dira-bar-fill ${behind ? 'dira-bar-behind' : 'dira-bar-ahead'}" style="width:${actual.toFixed(2)}%"></div>
      <div class="dira-bar-marker" style="left:${expected.toFixed(2)}%"></div>
    </div>`;
}

/** A status pill. */
export function statusPill(status: TargetStatus): SafeHtml {
  return safeHtml`<span class="dira-pill ${STATUS_CLASS[status]}">${STATUS_LABEL[status]}</span>`;
}

/**
 * The banner shown whenever the screen is resting on seed placeholders.
 *
 * Deliberately hard to miss: these numbers must never be mistaken for national
 * statistics.
 */
export function seedDataBanner(): SafeHtml {
  return safeHtml`<div class="dira-seed-banner" role="status">
      <strong>Seed data.</strong> These values are illustrative placeholders, not official statistics.
      Connect NBS, BoT, TRA, TANESCO and TCRA feeds before using any figure for decisions.
    </div>`;
}

/** Escape a value for use inside an HTML attribute in hand-built markup. */
export function attr(value: string): string {
  return escapeHtml(value);
}
