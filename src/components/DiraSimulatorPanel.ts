/**
 * DiraOS Simulator — "SimCity for Tanzania's economy", driven by the national
 * digital twin.
 *
 * The panel ships preset scenarios drawn from the questions Dira 2050 actually
 * raises — more generation, higher farm productivity, earlier digital
 * government — and shows what each does to the 2050 targets and to the
 * probability of arriving.
 *
 * Every number on this screen is `simulated`. It is a comparison between
 * interventions, not a forecast.
 */

import { Panel } from '@/components/Panel';
import { joinSafeHtml, safeHtml, type SafeHtml } from '@/utils/sanitize';
import { NATIONAL_LEVELS } from '@/config/dira/baseline-levels';
import { getTwinNode } from '@/config/dira/twin';
import {
  compareScenarios,
  leverFromPhysicalUnits,
  simulate,
  type ScenarioResult,
  type SimulationLever,
} from '@/services/dira/simulator';
import { getTargetsWithObservations, isUsingSeedData, loadSeedObservations } from '@/services/dira/store';
import { deltaClass, formatProbability, formatValue, seedDataBanner } from '@/components/dira/format';

interface ScenarioPreset {
  id: string;
  name: string;
  question: string;
  levers: SimulationLever[];
}

/**
 * Preset scenarios.
 *
 * Physical interventions are converted to percentage shocks against current
 * national levels, so "5,000 MW" means 5,000 MW rather than an abstract shock
 * size.
 */
function buildPresets(): ScenarioPreset[] {
  return [
    {
      id: 'generation-5gw',
      name: '+5,000 MW generation by 2032',
      question: 'What happens if Tanzania adds 5,000 MW of electricity generation?',
      levers: [
        leverFromPhysicalUnits(
          'energy.generation',
          5_000,
          NATIONAL_LEVELS.generationCapacityMw,
          '+5,000 MW installed capacity',
        ),
      ],
    },
    {
      id: 'agri-productivity-30',
      name: 'Agricultural productivity +30%',
      question: 'What happens if agricultural productivity increases by 30%?',
      levers: [{ nodeId: 'agriculture.productivity', change: 0.3, label: 'Yields up 30%' }],
    },
    {
      id: 'digital-gov-2035',
      name: 'Digital government by 2035',
      question: 'What if 80% of government services are digital by 2035 rather than 2050?',
      levers: [{ nodeId: 'digital.gov_services', change: 0.6, label: 'Digital service delivery accelerated' }],
    },
    {
      id: 'tourism-10m',
      name: '10 million tourists a year',
      question: 'What happens if Tanzania receives 10 million tourists annually?',
      levers: [{ nodeId: 'tourism.output', change: 0.8, label: 'Tourism volume up 80%' }],
    },
    {
      id: 'logistics-corridor',
      name: 'Major new port and corridor',
      question: 'What happens if Tanzania builds another major port and its corridor?',
      levers: [{ nodeId: 'transport.freight_capacity', change: 0.35, label: 'Freight capacity up 35%' }],
    },
    {
      id: 'skills-push',
      name: 'Tertiary enrolment doubled',
      question: 'What happens if tertiary and technical enrolment doubles?',
      levers: [{ nodeId: 'education.tertiary_enrolment', change: 1.0, label: 'Enrolment doubled' }],
    },
  ];
}

export class DiraSimulatorPanel extends Panel {
  constructor() {
    super({
      id: 'dira-simulator',
      title: 'Dira Simulator',
      infoTooltip:
        'Scenario simulation over the national digital twin. Shocks propagate along elasticity edges with lags, and the panel reports the change in each 2050 target and in the probability of reaching it. Structural model — comparisons, not forecasts.',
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
      this.showError('Failed to run simulations', () => void this.fetchData());
    }
  }

  /** The strongest causal chain behind a scenario's biggest impact. */
  private explanation(scenario: ScenarioResult): SafeHtml {
    const best = scenario.impacts.reduce((strongest, impact) =>
      Math.abs(impact.probabilityDelta) > Math.abs(strongest.probabilityDelta) ? impact : strongest,
    );
    const path = best.explanation[0];
    if (!path) return safeHtml``;

    const labels = path.nodes.map(nodeId => getTwinNode(nodeId)?.label ?? nodeId);
    return safeHtml`<div class="dira-path">${labels.join(' → ')}</div>`;
  }

  private scenarioBlock(scenario: ScenarioResult): SafeHtml {
    const moved = scenario.impacts
      .filter(impact => Math.abs(impact.probabilityDelta) >= 0.05)
      .sort((a, b) => Math.abs(b.probabilityDelta) - Math.abs(a.probabilityDelta))
      .slice(0, 5);

    const rows = moved.map(
      impact => safeHtml`<tr>
        <td class="dira-target-name">${impact.label}</td>
        <td class="dira-cell dira-num">${formatValue(impact.baselineProjection, impact.unit)}</td>
        <td class="dira-cell dira-num dira-target-value">${formatValue(impact.scenarioProjection, impact.unit)}</td>
        <td class="dira-cell dira-num">${formatProbability(impact.baselineProbability)}</td>
        <td class="dira-cell dira-num">${formatProbability(impact.scenarioProbability)}</td>
        <td class="dira-cell dira-num ${deltaClass(impact.probabilityDelta)}">
          ${`${impact.probabilityDelta >= 0 ? '+' : ''}${impact.probabilityDelta.toFixed(1)}pp`}
        </td>
      </tr>`,
    );

    return safeHtml`<div class="dira-scenario">
      <div class="dira-scenario-head">
        <div>
          <div class="dira-scenario-name">${scenario.name}</div>
          <div class="dira-citation">${scenario.levers.map(lever => lever.label ?? lever.nodeId).join('; ')}</div>
        </div>
        <div class="dira-scenario-score ${deltaClass(scenario.diraImpactScore)}">
          <div class="dira-scenario-score-value">${`${scenario.diraImpactScore >= 0 ? '+' : ''}${scenario.diraImpactScore.toFixed(1)}`}</div>
          <div class="dira-scenario-score-label">Dira impact</div>
        </div>
      </div>
      ${this.explanation(scenario)}
      ${
        rows.length > 0
          ? safeHtml`<table class="dira-table dira-table-compact">
              <thead>
                <tr>
                  <th>Target</th>
                  <th class="dira-num">Baseline 2050</th>
                  <th class="dira-num">Scenario 2050</th>
                  <th class="dira-num">P before</th>
                  <th class="dira-num">P after</th>
                  <th class="dira-num">Change</th>
                </tr>
              </thead>
              <tbody>${joinSafeHtml(rows)}</tbody>
            </table>`
          : safeHtml`<div class="dira-note">No target moves materially under this scenario.</div>`
      }
    </div>`;
  }

  private render(): void {
    const targets = getTargetsWithObservations();
    const scenarios = compareScenarios(
      buildPresets().map(preset => simulate(preset.name, preset.levers, targets)),
    );

    const html = safeHtml`
      <div class="dira-panel">
        ${isUsingSeedData() ? seedDataBanner() : safeHtml``}
        <div class="dira-note">
          Simulated outputs from a structural elasticity model. They rank interventions against each other;
          they are not forecasts and must not be published as such.
        </div>
        <div class="dira-scenarios">${joinSafeHtml(scenarios.map(scenario => this.scenarioBlock(scenario)))}</div>
      </div>
    `;

    this.setSafeContent(html);
  }
}
