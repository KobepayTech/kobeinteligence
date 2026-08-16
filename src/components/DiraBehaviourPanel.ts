/**
 * DiraOS Behavioural Rehearsal.
 *
 * The twin says what an intervention does. This panel says how much of it the
 * population is expected to actually deliver — and, more usefully, which plans
 * change rank once that is priced in.
 *
 * Rehearsals come from the vendored MiroFish agent simulator (`mirofish/`),
 * which is optional. Without it the panel says so plainly rather than
 * presenting an unrehearsed plan as a verified one.
 */

import { Panel } from '@/components/Panel';
import { joinSafeHtml, safeHtml, type SafeHtml } from '@/utils/sanitize';
import { NATIONAL_LEVELS } from '@/config/dira/baseline-levels';
import { leverFromPhysicalUnits, type SimulationLever } from '@/services/dira/simulator';
import { compareRehearsals, rankingChanges, rehearseScenario, type RehearsedScenario } from '@/services/dira/rehearsal';
import { getRehearsalResponses, isUsingSeedRehearsals, loadSeedRehearsals } from '@/services/dira/rehearsal-store';
import { getTargetsWithObservations, isUsingSeedData, loadSeedObservations } from '@/services/dira/store';
import { deltaClass, formatProbability, seedDataBanner } from '@/components/dira/format';

interface RehearsalPreset {
  name: string;
  levers: SimulationLever[];
}

function buildPresets(): RehearsalPreset[] {
  return [
    {
      name: '+5,000 MW generation by 2032',
      levers: [
        leverFromPhysicalUnits('energy.generation', 5_000, NATIONAL_LEVELS.generationCapacityMw, '+5,000 MW capacity'),
      ],
    },
    {
      name: 'Agricultural productivity +30%',
      levers: [{ nodeId: 'agriculture.productivity', change: 0.3, label: 'Yields up 30%' }],
    },
    {
      name: 'Agro-processing and cold chain build-out',
      levers: [{ nodeId: 'agroprocessing.capacity', change: 0.4, label: 'Processing capacity up 40%' }],
    },
    {
      name: 'Digital government by 2035',
      levers: [{ nodeId: 'digital.gov_services', change: 0.6, label: 'Digital service delivery accelerated' }],
    },
    {
      name: 'Connectivity and digital adoption push',
      levers: [{ nodeId: 'digital.adoption', change: 0.5, label: 'Digital adoption up 50%' }],
    },
  ];
}

export class DiraBehaviourPanel extends Panel {
  constructor() {
    super({
      id: 'dira-behaviour',
      title: 'Behavioural Rehearsal',
      infoTooltip:
        'Each plan run twice: as designed, and as the simulated population is expected to respond. The gap between them is adoption risk the macro twin cannot see. Rehearsals come from the MiroFish agent simulator and are always modelled, never measured.',
      className: 'panel-wide',
    });
  }

  public async fetchData(): Promise<void> {
    try {
      loadSeedObservations();
      loadSeedRehearsals();
      if (!this.element?.isConnected) return;
      this.render();
    } catch (error) {
      if (this.isAbortError(error)) return;
      if (!this.element?.isConnected) return;
      this.showError('Failed to run behavioural rehearsal', () => void this.fetchData());
    }
  }

  private scenarioRow(scenario: RehearsedScenario): SafeHtml {
    const { behaviour } = scenario;
    const weakest = behaviour.weakestLink;

    return safeHtml`<tr>
      <td class="dira-target-name">
        <div>${scenario.name}</div>
        ${
          weakest
            ? safeHtml`<div class="dira-citation">${weakest.drivers[0] ?? ''}</div>`
            : safeHtml`<div class="dira-citation">Not rehearsed — shown as planned</div>`
        }
      </td>
      <td class="dira-cell dira-num">${scenario.planned.diraImpactScore.toFixed(1)}</td>
      <td class="dira-cell dira-num dira-target-value">${scenario.adjusted.diraImpactScore.toFixed(1)}</td>
      <td class="dira-cell dira-num ${deltaClass(-scenario.behaviouralGap)}">
        ${`${scenario.behaviouralGap > 0 ? '−' : scenario.behaviouralGap < 0 ? '+' : ''}${Math.abs(scenario.behaviouralGap).toFixed(1)}`}
      </td>
      <td class="dira-cell dira-num">
        ${behaviour.rehearsedCount > 0 ? `×${behaviour.meanRealisation.toFixed(2)}` : '—'}
      </td>
      <td class="dira-cell dira-num">
        ${behaviour.rehearsedCount > 0 ? formatProbability(behaviour.meanConfidence) : '—'}
      </td>
      <td class="dira-cell dira-num">
        ${behaviour.rehearsedCount > 0 ? formatProbability(behaviour.peakResistanceRisk) : '—'}
      </td>
    </tr>`;
  }

  private render(): void {
    const targets = getTargetsWithObservations();
    const responses = getRehearsalResponses();

    const scenarios = compareRehearsals(
      buildPresets().map(preset => rehearseScenario(preset.name, preset.levers, targets, responses)),
    );

    const changes = rankingChanges(scenarios);
    const rehearsedAny = scenarios.some(scenario => scenario.behaviour.rehearsedCount > 0);

    const changeRows = changes.map(
      change => safeHtml`<li>
        <strong>${change.name}</strong> moves ${change.movement > 0 ? 'up' : 'down'}
        ${`${Math.abs(change.movement)}`} ${Math.abs(change.movement) === 1 ? 'place' : 'places'}
        — planned rank ${`${change.plannedRank}`}, delivered rank ${`${change.adjustedRank}`}.
      </li>`,
    );

    const html = safeHtml`
      <div class="dira-panel">
        ${isUsingSeedData() ? seedDataBanner() : safeHtml``}
        ${
          isUsingSeedRehearsals()
            ? safeHtml`<div class="dira-seed-banner" role="status">
                <strong>Illustrative rehearsals.</strong> These behavioural responses are placeholders, not
                agent-simulation output. Run the MiroFish service in <code>mirofish/</code> and load real
                rehearsals before using any of this to choose between plans.
              </div>`
            : safeHtml``
        }
        ${
          rehearsedAny
            ? safeHtml``
            : safeHtml`<div class="dira-note">
                No rehearsals loaded. Every plan below is shown exactly as planned — the absence of a
                behavioural signal is not evidence that a plan is safe.
              </div>`
        }

        <div class="dira-note">
          The macro twin says what an intervention does if it lands. A rehearsal says how much of it lands.
          Plans are ranked here by <strong>delivered</strong> impact, not planned impact.
        </div>

        <div class="dira-scroll">
          <table class="dira-table">
            <thead>
              <tr>
                <th>Plan</th>
                <th class="dira-num">Planned impact</th>
                <th class="dira-num">Delivered impact</th>
                <th class="dira-num">Behavioural gap</th>
                <th class="dira-num">Realisation</th>
                <th class="dira-num">Confidence</th>
                <th class="dira-num">Resistance risk</th>
              </tr>
            </thead>
            <tbody>${joinSafeHtml(scenarios.map(scenario => this.scenarioRow(scenario)))}</tbody>
          </table>
        </div>

        ${
          changeRows.length > 0
            ? safeHtml`<div class="dira-risks">
                <div class="dira-risks-title">Behaviour changes the ranking</div>
                <ul>${joinSafeHtml(changeRows)}</ul>
              </div>`
            : safeHtml``
        }
      </div>
    `;

    this.setSafeContent(html);
    this.setSeverity(changeRows.length > 0 ? 'medium' : 'none');
  }
}
