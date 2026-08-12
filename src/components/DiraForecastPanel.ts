/**
 * DiraOS Forecasts — "Will we reach 2050?"
 *
 * For each target: the probability of arriving, where the current pace actually
 * lands, the shortfall, and the acceleration needed to close it. This is the
 * screen that turns a red indicator into a number someone can be accountable
 * for.
 */

import { Panel } from '@/components/Panel';
import { joinSafeHtml, safeHtml, type SafeHtml } from '@/utils/sanitize';
import { assessTarget } from '@/services/dira/trajectory';
import { arrivalYearAtCurrentPace, detectRisks } from '@/services/dira/cycle';
import { getTargetsWithObservations, isUsingSeedData, loadSeedObservations } from '@/services/dira/store';
import { formatProbability, formatValue, seedDataBanner, statusPill } from '@/components/dira/format';

export class DiraForecastPanel extends Panel {
  constructor() {
    super({
      id: 'dira-forecast',
      title: 'Will we reach 2050?',
      infoTooltip:
        'Probability of each Dira 2050 target arriving on time, given the pace achieved since baseline. Probabilities narrow as the deadline approaches — early shortfalls are recoverable, late ones are not.',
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
      this.showError('Failed to compute 2050 forecasts', () => void this.fetchData());
    }
  }

  /** Format a pace, which is a rate for compound targets and units for linear. */
  private formatPace(rate: number, growth: 'linear' | 'compound', unit: string): string {
    if (growth === 'compound') return `${(rate * 100).toFixed(2)}%/yr`;
    return `${rate.toFixed(2)} ${unit}/yr`;
  }

  private render(): void {
    const targets = getTargetsWithObservations();
    const risks = detectRisks(targets);

    const assessed = targets
      .map(target => ({ target, assessment: assessTarget(target) }))
      .filter(entry => entry.assessment.status !== 'no-data')
      .sort((a, b) => a.assessment.probability - b.assessment.probability);

    const rows: SafeHtml[] = assessed.map(({ target, assessment }) => {
      const arrival = arrivalYearAtCurrentPace(target, assessment);
      const probabilityPct = Math.round(assessment.probability * 100);

      return safeHtml`<tr>
        <td class="dira-target-name">${target.label}</td>
        <td class="dira-cell">
          <div class="dira-prob-bar">
            <div class="dira-prob-fill ${probabilityPct < 40 ? 'dira-prob-low' : probabilityPct < 70 ? 'dira-prob-mid' : 'dira-prob-high'}" style="width:${probabilityPct}%"></div>
          </div>
        </td>
        <td class="dira-cell dira-num dira-prob-value">${formatProbability(assessment.probability)}</td>
        <td class="dira-cell dira-num">${formatValue(assessment.projectedValue, target.unit)}</td>
        <td class="dira-cell dira-num">${formatValue(target.targetValue, target.unit)}</td>
        <td class="dira-cell dira-num ${assessment.projectedShortfall > 0 ? 'dira-delta-down' : 'dira-delta-up'}">
          ${assessment.projectedShortfall > 0 ? formatValue(assessment.projectedShortfall, target.unit) : 'none'}
        </td>
        <td class="dira-cell dira-num">
          ${assessment.paceMeasurable ? this.formatPace(assessment.accelerationNeeded, target.growth, target.unit) : 'pace not yet measurable'}
        </td>
        <td class="dira-cell dira-num">${arrival === null ? 'never at this pace' : String(arrival)}</td>
        <td class="dira-cell">${statusPill(assessment.status)}</td>
      </tr>`;
    });

    const criticalRisks = risks
      .filter(risk => risk.severity === 'critical')
      .map(risk => safeHtml`<li>${risk.summary}</li>`);

    const html = safeHtml`
      <div class="dira-panel">
        ${isUsingSeedData() ? seedDataBanner() : safeHtml``}

        <div class="dira-scroll">
          <table class="dira-table">
            <thead>
              <tr>
                <th>Target</th>
                <th>Probability</th>
                <th class="dira-num">P(2050)</th>
                <th class="dira-num">Projected 2050</th>
                <th class="dira-num">Target</th>
                <th class="dira-num">Shortfall</th>
                <th class="dira-num">Acceleration needed</th>
                <th class="dira-num">Arrives</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>${joinSafeHtml(rows)}</tbody>
          </table>
        </div>

        ${
          criticalRisks.length > 0
            ? safeHtml`<div class="dira-risks">
                <div class="dira-risks-title">Critical — escalate</div>
                <ul>${joinSafeHtml(criticalRisks)}</ul>
              </div>`
            : safeHtml``
        }
      </div>
    `;

    this.setSafeContent(html);
    this.setSeverity(criticalRisks.length > 0 ? 'critical' : risks.length > 0 ? 'medium' : 'none');
  }
}
