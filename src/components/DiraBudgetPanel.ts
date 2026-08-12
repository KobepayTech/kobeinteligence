/**
 * DiraOS Budget Simulator.
 *
 * "Given TZS 10 trillion, where should it go to move Tanzania furthest toward
 * Dira 2050?"
 *
 * The optimiser allocates in chunks to whichever channel buys the most
 * additional Vision progress at the margin. Because every channel has
 * diminishing returns and an absorptive cap, the portfolio spreads on its own
 * — and each chunk placed can be explained.
 */

import { Panel } from '@/components/Panel';
import { joinSafeHtml, safeHtml, type SafeHtml } from '@/utils/sanitize';
import { DEFAULT_BUDGET_CHANNELS, optimiseBudget, type BudgetPlan } from '@/services/dira/budget';
import { getTargetsWithObservations, isUsingSeedData, loadSeedObservations } from '@/services/dira/store';
import { deltaClass, formatTzs, seedDataBanner } from '@/components/dira/format';

/** Budget the panel demonstrates with, in TZS. */
const DEMO_BUDGET_TZS = 10_000_000_000_000;
/** Allocation granularity. More chunks is finer but slower. */
const CHUNKS = 20;

export class DiraBudgetPanel extends Panel {
  constructor() {
    super({
      id: 'dira-budget',
      title: 'Budget Simulator',
      infoTooltip:
        'Allocates a budget across investment channels to maximise progress toward Dira 2050, and compares the result against an even split. Conversion rates from money to physical capacity are modelled assumptions, not project costings.',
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
      this.showError('Failed to optimise the budget', () => void this.fetchData());
    }
  }

  private planRows(plan: BudgetPlan): SafeHtml[] {
    return plan.allocations.map(
      allocation => safeHtml`<tr>
        <td class="dira-target-name">${allocation.label}</td>
        <td class="dira-cell">
          <div class="dira-bar dira-bar-plain">
            <div class="dira-bar-fill dira-bar-ahead" style="width:${(allocation.share * 100).toFixed(2)}%"></div>
          </div>
        </td>
        <td class="dira-cell dira-num">${`${(allocation.share * 100).toFixed(1)}%`}</td>
        <td class="dira-cell dira-num">${formatTzs(allocation.amount)}</td>
        <td class="dira-cell dira-num">${`+${(allocation.shock * 100).toFixed(1)}%`}</td>
      </tr>`,
    );
  }

  private render(): void {
    const targets = getTargetsWithObservations();
    const comparison = optimiseBudget(DEMO_BUDGET_TZS, DEFAULT_BUDGET_CHANNELS, targets, { chunks: CHUNKS });

    const unallocated =
      DEMO_BUDGET_TZS -
      comparison.recommended.allocations.reduce((sum, allocation) => sum + allocation.amount, 0);

    const html = safeHtml`
      <div class="dira-panel">
        ${isUsingSeedData() ? seedDataBanner() : safeHtml``}

        <div class="dira-budget-head">
          <div>
            <div class="dira-card-label">Budget to allocate</div>
            <div class="dira-headline-value">${formatTzs(DEMO_BUDGET_TZS)}</div>
          </div>
          <div>
            <div class="dira-card-label">Dira impact — recommended</div>
            <div class="dira-headline-value ${deltaClass(comparison.recommended.diraImpactScore)}">
              ${comparison.recommended.diraImpactScore.toFixed(1)}
            </div>
          </div>
          <div>
            <div class="dira-card-label">Dira impact — even split</div>
            <div class="dira-headline-value">${comparison.evenSplit.diraImpactScore.toFixed(1)}</div>
          </div>
          <div>
            <div class="dira-card-label">Improvement</div>
            <div class="dira-headline-value ${deltaClass(comparison.improvement)}">
              ${`${comparison.improvement >= 0 ? '+' : ''}${comparison.improvement.toFixed(1)}`}
            </div>
          </div>
        </div>

        <div class="dira-note">
          Impact is the mean gain in probability of reaching each Dira 2050 target, in percentage points.
          Money-to-capacity conversion rates are the weakest assumption in the model — replace them with
          unit costs from real project appraisals before using this to set a budget.
        </div>

        <table class="dira-table">
          <thead>
            <tr>
              <th>Recommended portfolio</th>
              <th>Share</th>
              <th class="dira-num">%</th>
              <th class="dira-num">Amount</th>
              <th class="dira-num">Capacity gain</th>
            </tr>
          </thead>
          <tbody>${joinSafeHtml(this.planRows(comparison.recommended))}</tbody>
        </table>

        ${
          unallocated > 1
            ? safeHtml`<div class="dira-note">
                ${formatTzs(unallocated)} left unallocated — no remaining channel could absorb it usefully
                within its capacity limit.
              </div>`
            : safeHtml``
        }
      </div>
    `;

    this.setSafeContent(html);
  }
}
