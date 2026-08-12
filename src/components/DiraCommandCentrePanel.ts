/**
 * DiraOS National Command Centre — the home screen.
 *
 * Answers, in one view, the three questions that matter monthly: where the
 * Vision stands, where it should stand by now, and which goals are carrying or
 * dragging the total.
 */

import { Panel } from '@/components/Panel';
import { joinSafeHtml, safeHtml, type SafeHtml } from '@/utils/sanitize';
import { DIRA_GOALS } from '@/config/dira/vision';
import { assessVision, type TrajectoryAssessment } from '@/services/dira/trajectory';
import { currentStage } from '@/services/dira/cycle';
import { getTargetsWithObservations, isUsingSeedData, loadSeedObservations } from '@/services/dira/store';
import {
  formatDeltaPp,
  formatValue,
  progressBar,
  seedDataBanner,
  statusPill,
  deltaClass,
} from '@/components/dira/format';
import type { DiraTarget } from '@/types/dira';

export class DiraCommandCentrePanel extends Panel {
  constructor() {
    super({
      id: 'dira-command-centre',
      title: 'Tanzania 2050 — National Command Centre',
      infoTooltip:
        'Overall progress toward Dira 2050 against the trajectory required to arrive by 2050. Values sourced from official statistics where available, otherwise nowcast or seed estimates — each labelled.',
      className: 'panel-wide',
    });
  }

  public async fetchData(): Promise<void> {
    try {
      loadSeedObservations();
      if (!this.element?.isConnected) return;
      this.render();
    } catch (error) {
      if (this.isAbortError(error)) return;
      if (!this.element?.isConnected) return;
      this.showError('Failed to compute Vision progress', () => void this.fetchData());
    }
  }

  /** Mean progress and expected progress across the targets of one goal. */
  private goalRow(goalId: string, targets: DiraTarget[], assessments: TrajectoryAssessment[]): SafeHtml | null {
    const goal = DIRA_GOALS.find(candidate => candidate.id === goalId);
    if (!goal) return null;

    const ids = new Set(targets.filter(target => target.goalId === goalId).map(target => target.id));
    const scored = assessments.filter(
      assessment => ids.has(assessment.targetId) && assessment.status !== 'no-data',
    );
    if (scored.length === 0) return null;

    const mean = (pick: (assessment: TrajectoryAssessment) => number): number =>
      scored.reduce((sum, assessment) => sum + pick(assessment), 0) / scored.length;

    const progress = mean(assessment => assessment.progressPct);
    const expected = mean(assessment => assessment.expectedProgressPct);
    const variance = progress - expected;
    const worst = scored.reduce((lowest, assessment) =>
      assessment.probability < lowest.probability ? assessment : lowest,
    );

    return safeHtml`<tr>
      <td class="dira-goal-name">
        <div>${goal.label}</div>
        <div class="dira-goal-sw">${goal.labelSw}</div>
      </td>
      <td class="dira-cell">${progressBar(progress, expected)}</td>
      <td class="dira-cell dira-num">${`${progress.toFixed(1)}%`}</td>
      <td class="dira-cell dira-num">${`${expected.toFixed(1)}%`}</td>
      <td class="dira-cell dira-num ${deltaClass(variance)}">${formatDeltaPp(variance)}</td>
      <td class="dira-cell">${statusPill(worst.status)}</td>
    </tr>`;
  }

  private render(): void {
    const targets = getTargetsWithObservations();
    const vision = assessVision(targets);
    const stage = currentStage();

    const goalRows = DIRA_GOALS.map(goal => this.goalRow(goal.id, targets, vision.assessments)).filter(
      (row): row is SafeHtml => row !== null,
    );

    const headlineTargets = ['gdp-total', 'extreme-poverty', 'formal-employment', 'electricity-per-capita'];
    const headlineCards = headlineTargets
      .map(targetId => {
        const target = targets.find(candidate => candidate.id === targetId);
        const assessment = vision.assessments.find(candidate => candidate.targetId === targetId);
        if (!target || !assessment?.current) return null;

        return safeHtml`<div class="dira-card">
          <div class="dira-card-label">${target.label}</div>
          <div class="dira-card-value">${formatValue(assessment.current.value, target.unit)}</div>
          <div class="dira-card-target">of ${formatValue(target.targetValue, target.unit)} by 2050</div>
          <div class="dira-card-status">${statusPill(assessment.status)}</div>
        </div>`;
      })
      .filter((card): card is SafeHtml => card !== null);

    const html = safeHtml`
      <div class="dira-panel">
        ${isUsingSeedData() ? seedDataBanner() : safeHtml``}

        <div class="dira-headline">
          <div class="dira-headline-label">Overall Vision progress</div>
          <div class="dira-headline-value">${`${vision.overallProgressPct.toFixed(1)}%`}</div>
          ${progressBar(vision.overallProgressPct, vision.expectedProgressPct)}
          <div class="dira-headline-meta">
            <span>Expected by now: <strong>${`${vision.expectedProgressPct.toFixed(1)}%`}</strong></span>
            <span class="${deltaClass(vision.variancePct)}">Variance: <strong>${formatDeltaPp(vision.variancePct)}</strong></span>
            <span>${statusPill(vision.status)}</span>
          </div>
        </div>

        <div class="dira-cards">${joinSafeHtml(headlineCards)}</div>

        <div class="dira-counts">
          <span class="dira-count dira-status-on-track">${`${vision.counts['on-track']} on track`}</span>
          <span class="dira-count dira-status-at-risk">${`${vision.counts['at-risk']} at risk`}</span>
          <span class="dira-count dira-status-off-track">${`${vision.counts['off-track']} off track`}</span>
          <span class="dira-count dira-status-achieved">${`${vision.counts.achieved} achieved`}</span>
          <span class="dira-count dira-status-no-data">${`${vision.counts['no-data']} no data`}</span>
        </div>

        <table class="dira-table">
          <thead>
            <tr>
              <th>National goal</th>
              <th>Trajectory</th>
              <th class="dira-num">Actual</th>
              <th class="dira-num">Required</th>
              <th class="dira-num">Variance</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${joinSafeHtml(goalRows)}</tbody>
        </table>

        <div class="dira-footnote">
          ${`${Math.round(vision.modelledShare * 100)}% of contributing observations are modelled rather than official.`}
          ${stage ? ` Monthly cycle stage: ${stage.label}.` : ''}
        </div>
      </div>
    `;

    this.setSafeContent(html);
    this.setSeverity(
      vision.status === 'off-track' ? 'high' : vision.status === 'at-risk' ? 'medium' : 'none',
    );
  }
}
