import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';

import { GenericEmptyState } from '@2026-p4-fe/ui';

import { SourceHealthStatus, SourceIngestionStats } from '../../data-access/ingestion-event.model';
import { DEFAULT_THRESHOLD_MINUTES } from '../freshness-header-badge/freshness-header-badge.component';
import {
  attentionRank,
  formatErrorRatio,
  SourceHealthBadgeComponent,
  sourceHealth,
} from '../source-health-badge/source-health-badge.component';
import { sourceLabel } from '../../data-access/ingestion-labels';

/** Stats of a single source enriched with its health, age and rates. */
export interface SourceSummaryCard {
  stats: SourceIngestionStats;
  /** Readable name of the source; its code stays the identifier. */
  name: string;
  health: SourceHealthStatus;
  /** How long ago the last event arrived, e.g. "hace 1 h 19 min"; "—" if it never published. */
  age: string;
  /** Events accepted in the last hour; `null` when the backend does not send it or it never published. */
  eventsLastHour: number | null;
  /** Cumulative error ratio, e.g. "20 %"; `null` when the backend does not send it or it never published. */
  errorRatio: string | null;
}

/**
 * True once the source sent something. A silent one keeps its rates hidden, so "0 % de errores"
 * never sits beside "Sin eventos".
 */
function published(stats: SourceIngestionStats): boolean {
  return stats.minutesSinceLastEvent !== null && stats.eventsProcessed + stats.deadLettered > 0;
}

/** Readable age of the last event: minutes, then hours and minutes, then days. */
export function describeAge(minutes: number | null): string {
  if (minutes === null) {
    return '—';
  }
  if (minutes < 60) {
    return `hace ${minutes} min`;
  }
  if (minutes < 24 * 60) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest === 0 ? `hace ${hours} h` : `hace ${hours} h ${rest} min`;
  }
  return `hace ${Math.floor(minutes / (24 * 60))} d`;
}

/**
 * Overview of the ingestion monitor (S7, HU08/HU10/HU21): one card per source, the ones
 * that need attention first, each with its health light, the age of its last event, its
 * events in the last hour and error ratio (when the backend sends them) and its
 * processed / duplicate / failed counters. A card opens that source's events.
 */
@Component({
  selector: 'app-ingestion-summary-panel',
  standalone: true,
  imports: [DatePipe, GenericEmptyState, SourceHealthBadgeComponent],
  template: `
    @if (cards().length === 0) {
      <generic-empty-state
        [title]="'Sin fuentes de ingesta'"
        description="El backend no informó ninguna fuente de eventos."
      />
    } @else {
      <p class="sources-summary" [class.needs-attention]="attentionCount() > 0" aria-live="polite">
        {{ summaryLabel() }}
      </p>

      <!-- The card opens through its button, stretched over the whole card; the health light
           stays above it as its own control, since a tooltip trigger cannot sit inside a button. -->
      <ul class="source-grid">
        @for (card of cards(); track card.stats.sourceTeam) {
          <li
            class="source-card"
            [class.is-late]="card.health === 'STALE'"
            [class.is-degraded]="card.health === 'DEGRADED'"
          >
            <span class="source-top">
              <button
                type="button"
                class="source-open"
                [attr.aria-label]="'Ver eventos de ' + card.name"
                (click)="sourceSelect.emit(card.stats.sourceTeam)"
              >
                <span class="source-name">{{ card.name }}</span>
              </button>
              <app-source-health-badge class="source-health" [stats]="card.stats" />
            </span>
            <time
              class="last-event"
              [attr.datetime]="card.stats.lastEventAt"
              [attr.title]="
                card.stats.lastEventAt
                  ? 'Último evento: ' + (card.stats.lastEventAt | date: 'dd/MM/yyyy HH:mm:ss')
                  : null
              "
            >
              Último evento {{ card.age }}
            </time>
            @if (card.eventsLastHour !== null || card.errorRatio !== null) {
              <span class="counters">
                @if (card.eventsLastHour !== null) {
                  <span>
                    <b>{{ card.eventsLastHour }}</b>
                    en la última hora
                  </span>
                }
                @if (card.errorRatio !== null) {
                  <span [class.has-dead-letters]="card.health === 'DEGRADED'">
                    <b>{{ card.errorRatio }}</b>
                    de errores (histórico)
                  </span>
                }
              </span>
            }
            <span class="counters">
              <span>
                <b>{{ card.stats.eventsProcessed }}</b>
                procesados
              </span>
              <span>
                <b>{{ card.stats.duplicatesDiscarded }}</b>
                duplicados
              </span>
              <span
                class="dead-letters"
                [class.has-dead-letters]="card.stats.deadLettered > 0"
                title="Eventos que no se pudieron procesar"
              >
                <b>{{ card.stats.deadLettered }}</b>
                con error
              </span>
            </span>
            <span class="open-hint" aria-hidden="true">Ver eventos →</span>
          </li>
        }
      </ul>

      <p class="threshold-note">
        Atrasado: más de {{ thresholdMinutes() }} min sin recibir eventos.
      </p>
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: 0.75rem;
      }

      .sources-summary {
        margin: 0;
        font-size: 0.9375rem;
        color: var(--tpi-success);
      }

      .sources-summary.needs-attention {
        color: var(--tpi-warning);
      }

      /* Cards share one size whatever the number of sources: they wrap into new rows. */
      .source-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(18rem, 100%), 1fr));
        gap: 1rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .source-card {
        position: relative;
        display: grid;
        align-content: start;
        gap: 0.5rem;
        height: 100%;
        padding: 1rem 1.25rem;
        border: 1px solid var(--tpi-border);
        border-radius: var(--radius-card, 0.5rem);
        background: var(--tpi-surface);
        color: var(--tpi-text);
        cursor: pointer;
        transition:
          border-color 0.15s ease,
          background-color 0.15s ease;
      }

      .source-card.is-late {
        border-left: 3px solid var(--tpi-warning);
      }

      .source-card.is-degraded {
        border-left: 3px solid var(--tpi-danger);
      }

      .source-card:hover {
        border-color: var(--tpi-primary);
        background: color-mix(in srgb, var(--tpi-primary) 6%, var(--tpi-surface));
      }

      .source-top {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem;
      }

      .source-open {
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
      }

      /* The whole card is the click target of its button. */
      .source-open::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: var(--radius-card, 0.5rem);
      }

      .source-open:focus-visible {
        outline: none;
      }

      .source-open:focus-visible::after {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 2px;
      }

      /* Above the stretched button, so its tooltip opens instead of the source. */
      .source-health {
        position: relative;
        z-index: 1;
      }

      .source-name {
        font-size: 1.125rem;
        font-weight: 700;
      }

      /* Above the stretched button too, so their exact-value titles show on hover. */
      .last-event,
      .dead-letters {
        position: relative;
        z-index: 1;
      }

      .last-event {
        justify-self: start;
        font-size: 0.875rem;
        color: var(--tpi-text-secondary);
      }

      .counters {
        display: flex;
        flex-wrap: wrap;
        gap: 0.125rem 1rem;
        font-size: 0.875rem;
        color: var(--tpi-text-secondary);
        font-variant-numeric: tabular-nums;
      }

      .counters b {
        color: var(--tpi-text);
        font-weight: 600;
      }

      .counters .has-dead-letters,
      .counters .has-dead-letters b {
        color: var(--tpi-danger);
      }

      .open-hint {
        justify-self: end;
        font-size: 0.875rem;
        color: var(--tpi-primary);
      }

      .threshold-note {
        margin: 0;
        font-size: 0.8125rem;
        color: var(--tpi-text-secondary);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionSummaryPanelComponent {
  readonly stats = input.required<SourceIngestionStats[]>();
  /** Emits the source team whose events the admin wants to see. */
  readonly sourceSelect = output<string>();

  /** Sources that need attention first (late or never published, then with errors), then by name. */
  readonly cards = computed<SourceSummaryCard[]>(() =>
    this.stats()
      .map(stats => ({
        stats,
        name: sourceLabel(stats.sourceTeam),
        health: sourceHealth(stats),
        age: describeAge(stats.minutesSinceLastEvent),
        eventsLastHour:
          published(stats) && typeof stats.eventsLastHour === 'number'
            ? stats.eventsLastHour
            : null,
        errorRatio:
          published(stats) && typeof stats.errorRatio === 'number'
            ? formatErrorRatio(stats.errorRatio)
            : null,
      }))
      .sort(
        (a, b) => attentionRank(a.health) - attentionRank(b.health) || a.name.localeCompare(b.name),
      ),
  );

  /** Late sources, including the ones that never published. */
  readonly lateCount = computed(() => this.cards().filter(card => card.health === 'STALE').length);
  /** On time but with more than 5 % of their events failed. */
  readonly degradedCount = computed(
    () => this.cards().filter(card => card.health === 'DEGRADED').length,
  );
  readonly attentionCount = computed(() => this.lateCount() + this.degradedCount());

  /**
   * One line for every source: "Todos al día", "1 de 6 atrasado", "1 de 6 con errores" or
   * "2 de 6 atrasados y 1 con errores". A source counts once, by its state.
   */
  readonly summaryLabel = computed(() => {
    const late = this.lateCount();
    const degraded = this.degradedCount();
    const total = this.stats().length;
    const lateWord = late === 1 ? 'atrasado' : 'atrasados';
    if (late === 0 && degraded === 0) {
      return 'Todos al día';
    }
    if (degraded === 0) {
      return `${late} de ${total} ${lateWord}`;
    }
    if (late === 0) {
      return `${degraded} de ${total} con errores`;
    }
    return `${late} de ${total} ${lateWord} y ${degraded} con errores`;
  });

  /** PAR-23 is global: the backend sends the same threshold in every source. */
  readonly thresholdMinutes = computed(
    () => this.stats()[0]?.thresholdMinutes ?? DEFAULT_THRESHOLD_MINUTES,
  );
}
