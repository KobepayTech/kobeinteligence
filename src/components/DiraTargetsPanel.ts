/**
 * DiraOS Goals & KPIs — every Dira 2050 target against its required path.
 *
 * The column that earns its place is "required by now": a target at 34% tells
 * you nothing until you know whether 35% was due.
 */

import { Panel } from '@/components/Panel';
import { joinSafeHtml, safeHtml, type SafeHtml } from '@/utils/sanitize';
import { assessTarget } from '@/services/dira/trajectory';
import { getTargetsWithObservations, isUsingSeedData, loadSeedObservations } from '@/services/dira/store';
import {
  deltaClass,
  formatDeltaPp,
  formatProbability,
  formatValue,
  progressBar,
  provenanceChip,
  seedDataBanner,
  statusPill,
} from '@/components/dira/format';

export class DiraTargetsPanel extends Panel {
  constructor() {
    super({
      id: 'dira-targets',
      title: 'Dira 2050 — Goals & KPIs',
      infoTooltip:
        'Every quantified Dira 2050 target with its baseline, current value, the value required today to stay on the 2050 path, and the probability of arriving on time.',
      className: 'panel-wide',
      showCount: true,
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
      this.showError('Failed to assess Dira 2050 targets', () => void this.fetchData());
    }
  }

  private render(): void {
    const targets = getTargetsWithObservations();

    const rows: SafeHtml[] = targets.map(target => {
      const assessment = assessTarget(target);
      const current = assessment.current;

      return safeHtml`<tr>
        <td class="dira-target-name">
          <div>${target.label}</div>
          <div class="dira-goal-sw">${target.labelSw}</div>
          <div class="dira-citation">${target.citation}</div>
        </td>
        <td class="dira-cell dira-num">${formatValue(target.baseline.value, target.unit)}</td>
        <td class="dira-cell dira-num">
          ${current ? formatValue(current.value, target.unit) : '—'}
          ${current ? provenanceChip(current.provenance) : safeHtml``}
        </td>
        <td class="dira-cell dira-num">${formatValue(assessment.requiredNow, target.unit)}</td>
        <td class="dira-cell dira-num dira-target-value">${formatValue(target.targetValue, target.unit)}</td>
        <td class="dira-cell">${progressBar(assessment.progressPct, assessment.expectedProgressPct)}</td>
        <td class="dira-cell dira-num ${deltaClass(assessment.variancePct)}">${formatDeltaPp(assessment.variancePct)}</td>
        <td class="dira-cell dira-num">${assessment.status === 'no-data' ? '—' : formatProbability(assessment.probability)}</td>
        <td class="dira-cell">${statusPill(assessment.status)}</td>
      </tr>`;
    });

    const html = safeHtml`
      <div class="dira-panel">
        ${isUsingSeedData() ? seedDataBanner() : safeHtml``}
        <div class="dira-scroll">
          <table class="dira-table">
            <thead>
              <tr>
                <th>Target</th>
                <th class="dira-num">Baseline 2025</th>
                <th class="dira-num">Current</th>
                <th class="dira-num">Required now</th>
                <th class="dira-num">2050 target</th>
                <th>Trajectory</th>
                <th class="dira-num">Variance</th>
                <th class="dira-num">P(2050)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>${joinSafeHtml(rows)}</tbody>
          </table>
        </div>
      </div>
    `;

    this.setSafeContent(html);
    this.setCount(targets.length);
  }
}
