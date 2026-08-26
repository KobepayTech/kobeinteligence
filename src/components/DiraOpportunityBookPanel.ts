/**
 * DiraOS Opportunity & Demand Intelligence.
 *
 * The economic-mobilisation half of DiraOS. Rather than asking only whether
 * institutions are hitting the 2050 targets, this asks what Tanzania needs,
 * who supplies it today, and what Tanzanian businesses could supply instead.
 *
 * The column that matters most is **realistically replaceable**. A large import
 * bill is not an opportunity unless the country could plausibly make the thing;
 * telling a ministry otherwise sends capital at industries that cannot compete.
 */

import { Panel } from '@/components/Panel';
import { joinSafeHtml, safeHtml, type SafeHtml } from '@/utils/sanitize';
import { SEED_PRODUCT_MARKETS } from '@/config/dira/product-markets';
import { connectorReadiness } from '@/services/dira/connectors';
import { getInstitution } from '@/config/dira/institutions';
import {
  institutionBook,
  missedOpportunities,
  type BookEntry,
  type OpportunityBook,
} from '@/services/dira/opportunity-book';
import { formatUsd } from '@/components/dira/format';
import type { OpportunityStage } from '@/types/dira-structure';

/** Ministries whose books are shown. */
const BOOK_INSTITUTIONS = ['moa', 'moe', 'mow', 'moict', 'mowt', 'moh'];

const STAGE_LABEL: Record<OpportunityStage, string> = {
  negotiated: 'Negotiated',
  financed: 'Financed',
  planned: 'Planned',
  upcoming: 'Upcoming',
  open: 'Open',
  awarded: 'Awarded',
  implementing: 'Implementing',
};

/** Stages before bidding opens read as opportunity; after, as closed. */
const STAGE_CLASS: Record<OpportunityStage, string> = {
  negotiated: 'dira-stage-early',
  financed: 'dira-stage-early',
  planned: 'dira-stage-early',
  upcoming: 'dira-stage-early',
  open: 'dira-stage-open',
  awarded: 'dira-stage-closed',
  implementing: 'dira-stage-closed',
};

export class DiraOpportunityBookPanel extends Panel {
  constructor() {
    super({
      id: 'dira-opportunity-book',
      title: 'Opportunity & Demand Intelligence',
      infoTooltip:
        'What Tanzania needs, who supplies it, and what the unmet gap is worth — by ministry. An import only becomes an opportunity once it passes a local-production feasibility screen, so a large import bill for something the country cannot make is reported as not viable rather than as a missed opportunity.',
      className: 'panel-wide',
      showCount: true,
    });
  }

  public async fetchData(): Promise<void> {
    try {
      if (!this.element?.isConnected) return;
      this.render();
    } catch (error) {
      if (this.isAbortError(error)) return;
      if (!this.element?.isConnected) return;
      this.showError('Failed to build the opportunity book', () => void this.fetchData());
    }
  }

  private entryRow(entry: BookEntry): SafeHtml {
    const { gap } = entry;
    const notViable = gap.feasibility.band === 'not-viable';

    return safeHtml`<tr>
      <td class="dira-target-name">
        <div>${entry.productName}</div>
        <div class="dira-goal-sw">${entry.productNameSw}</div>
      </td>
      <td class="dira-cell dira-num">${formatUsd(gap.domesticDemand)}</td>
      <td class="dira-cell dira-num">${`${(gap.importDependence * 100).toFixed(0)}%`}</td>
      <td class="dira-cell">
        <span class="dira-pill ${notViable ? 'dira-status-off-track' : 'dira-status-on-track'}">
          ${gap.feasibility.band}
        </span>
      </td>
      <td class="dira-cell dira-num ${notViable ? 'dira-delta-flat' : 'dira-target-value'}">
        ${notViable ? 'not viable' : formatUsd(gap.importSubstitutionUsd)}
      </td>
      <td class="dira-cell dira-num">${formatUsd(gap.exportOpportunityUsd)}</td>
      <td class="dira-cell dira-num">${formatUsd(gap.procurementOpportunityUsd)}</td>
      <td class="dira-cell dira-num dira-target-value">${formatUsd(gap.addressableUsd)}</td>
      <td class="dira-cell">
        <span class="dira-pill ${STAGE_CLASS[entry.stage]}">${STAGE_LABEL[entry.stage]}</span>
      </td>
      <td class="dira-cell dira-num"><div class="dira-score-badge">${entry.score.total.toFixed(0)}</div></td>
    </tr>`;
  }

  private bookBlock(book: OpportunityBook): SafeHtml {
    if (book.entries.length === 0) return safeHtml``;

    return safeHtml`<div class="dira-scenario">
      <div class="dira-scenario-head">
        <div>
          <div class="dira-scenario-name">${book.ownerName}</div>
          <div class="dira-citation">
            ${`${book.entries.length} markets · ${formatUsd(book.totalOpenProcurementUsd)} in public demand not yet awarded`}
          </div>
        </div>
        <div class="dira-scenario-score">
          <div class="dira-scenario-score-value">${formatUsd(book.totalAddressableUsd)}</div>
          <div class="dira-scenario-score-label">Addressable / year</div>
        </div>
      </div>
      <div class="dira-scroll">
        <table class="dira-table dira-table-compact">
          <thead>
            <tr>
              <th>Market</th>
              <th class="dira-num">Demand</th>
              <th class="dira-num">Imported</th>
              <th>Can we make it?</th>
              <th class="dira-num">Replaceable</th>
              <th class="dira-num">Export gap</th>
              <th class="dira-num">Open tenders</th>
              <th class="dira-num">Addressable</th>
              <th>Stage</th>
              <th class="dira-num">Score</th>
            </tr>
          </thead>
          <tbody>${joinSafeHtml(book.entries.map(entry => this.entryRow(entry)))}</tbody>
        </table>
      </div>
    </div>`;
  }

  private render(): void {
    const books = BOOK_INSTITUTIONS.map(id => institutionBook(id, SEED_PRODUCT_MARKETS))
      .filter((book): book is OpportunityBook => book !== null && book.entries.length > 0)
      .sort((a, b) => b.totalAddressableUsd - a.totalAddressableUsd);

    const missed = missedOpportunities(SEED_PRODUCT_MARKETS).slice(0, 5);
    const readiness = connectorReadiness();

    const missedRows = missed.map(entry => {
      const owner = entry.institutionIds.map(id => getInstitution(id)?.name ?? id).join(', ');
      return safeHtml`<tr>
        <td class="dira-target-name">${entry.productName}</td>
        <td class="dira-cell dira-num">${formatUsd(entry.annualDemandUsd)}</td>
        <td class="dira-cell dira-num">${formatUsd(entry.localSupplyUsd)}</td>
        <td class="dira-cell dira-num">${formatUsd(entry.importsUsd)}</td>
        <td class="dira-cell dira-num dira-target-value">${formatUsd(entry.realisticallyReplaceableUsd)}</td>
        <td class="dira-cell dira-targets-affected">${owner}</td>
      </tr>`;
    });

    const html = safeHtml`
      <div class="dira-panel">
        <div class="dira-seed-banner" role="status">
          <strong>Seed markets.</strong> Every figure below is an illustrative placeholder, not a trade,
          production or procurement statistic. ${`${readiness.live} of ${readiness.total}`} data connectors are live
          (${`${readiness.normaliserReady}`} have normalisers ready) — connect NeST, UN Comtrade, FAOSTAT, NBS,
          IATI and World Bank procurement before any value here informs an investment.
        </div>

        <div class="dira-note">
          An import is only an opportunity if Tanzania could realistically make the thing. Markets that fail
          the feasibility screen are shown as <strong>not viable</strong> rather than counted, however large
          the import bill.
        </div>

        <div class="dira-scenarios">${joinSafeHtml(books.map(book => this.bookBlock(book)))}</div>

        ${
          missedRows.length > 0
            ? safeHtml`<div class="dira-risks">
                <div class="dira-risks-title">Largest realistically replaceable imports</div>
                <div class="dira-scroll">
                  <table class="dira-table dira-table-compact">
                    <thead>
                      <tr>
                        <th>Market</th>
                        <th class="dira-num">Demand</th>
                        <th class="dira-num">Local supply</th>
                        <th class="dira-num">Imports</th>
                        <th class="dira-num">Replaceable</th>
                        <th>Responsible</th>
                      </tr>
                    </thead>
                    <tbody>${joinSafeHtml(missedRows)}</tbody>
                  </table>
                </div>
              </div>`
            : safeHtml``
        }
      </div>
    `;

    this.setSafeContent(html);
    this.setCount(books.reduce((sum, book) => sum + book.entries.length, 0));
  }
}
