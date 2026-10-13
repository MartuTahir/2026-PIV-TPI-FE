import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';

import { ArcadeTone, GenericBadge, GenericEmptyState } from '@2026-p4-fe/ui';

import { SourceIngestionStats } from '../../data-access/ingestion-event.model';
import { DEFAULT_THRESHOLD_MINUTES } from '../freshness-header-badge/freshness-header-badge.component';
import { sourceLabel } from '../../data-access/ingestion-labels';

/** Freshness badge content; the label always carries text, never color alone. */
export interface FreshnessBadge {
  tone: ArcadeTone;
  label: string;
}

/** Stats of a single source enriched with its freshness badge and age. */
export interface SourceSummaryCard {
  stats: SourceIngestionStats;
  /** Readable name of the source; its code stays the identifier. */
  name: string;
  freshness: FreshnessBadge;
  /** How long ago the last event arrived, e.g. "hace 1 h 19 min"; "—" if it never published. */
  age: string;
}

/**
 * Maps the backend freshness flags of a source to a short state. How late it is
 * goes beside it (`describeAge`) and the threshold once under the list, so the
 * badge never repeats them. A source that never published is stale for the backend.
 */
export function describeFreshness(stats: SourceIngestionStats): FreshnessBadge {
  if (stats.minutesSinceLastEvent === null) {
    return { tone: 'gold', label: 'Sin eventos' };
  }
  if (stats.stale) {
    return { tone: 'gold', label: 'Atrasado' };
  }
  return { tone: 'success', label: 'Al día' };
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
 * Overview of the ingestion monitor (S7, HU08/HU10): one card per source, the ones
 * that need attention first, each with its state, the age of its last event and its
 * processed / duplicate / failed counters. A card opens that source's events.
 */
@Component({
  selector: 'app-ingestion-summary-panel',
  standalone: true,
  imports: [DatePipe, GenericBadge, GenericEmptyState],
  template: `
    @if (cards().length === 0) {
      <generic-empty-state
        title="Sin fuentes de ingesta"
        description="El backend no informó ninguna fuente de eventos."
      />
    } @else {
      <p class="sources-summary" [class.is-late]="lateCount() > 0" aria-live="polite">
        {{ summaryLabel() }}
      </p>

      <ul class="source-grid">
        @for (card of cards(); track card.stats.sourceTeam) {
          <li>
            <button
              type="button"
              class="source-card"
              [class.is-late]="card.stats.stale"
              [attr.aria-label]="'Ver eventos de ' + card.name"
              (click)="sourceSelect.emit(card.stats.sourceTeam)"
            >
              <span class="source-top">
                <span class="source-name">{{ card.name }}</span>
                <generic-badge [tone]="card.freshness.tone" size="sm">
                  {{ card.freshness.label }}
                </generic-badge>
              </span>
              <span
                class="last-event"
                [attr.title]="
                  card.stats.lastEventAt
                    ? 'Último evento: ' + (card.stats.lastEventAt | date: 'dd/MM/yyyy HH:mm:ss')
                    : null
                "
              >
                Último evento {{ card.age }}
              </span>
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
                  [class.has-dead-letters]="card.stats.deadLettered > 0"
                  title="Eventos que no se pudieron procesar"
                >
                  <b>{{ card.stats.deadLettered }}</b>
                  con error
                </span>
              </span>
              <span class="open-hint" aria-hidden="true">Ver eventos →</span>
            </button>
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

      .sources-summary.is-late {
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
        display: grid;
        gap: 0.5rem;
        width: 100%;
        height: 100%;
        padding: 1rem 1.25rem;
        border: 1px solid var(--tpi-border);
        border-radius: var(--radius-card, 0.5rem);
        background: var(--tpi-surface);
        color: var(--tpi-text);
        font: inherit;
        text-align: left;
        cursor: pointer;
        transition:
          border-color 0.15s ease,
          background-color 0.15s ease;
      }

      .source-card.is-late {
        border-left: 3px solid var(--tpi-warning);
      }

      .source-card:hover {
        border-color: var(--tpi-primary);
        background: color-mix(in srgb, var(--tpi-primary) 6%, var(--tpi-surface));
      }

      .source-card:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 2px;
      }

      .source-top {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }

      .source-name {
        font-size: 1.125rem;
        font-weight: 700;
      }

      .last-event {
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

  /** Sources that need attention (late or never published) first, then by name. */
  readonly cards = computed<SourceSummaryCard[]>(() =>
    this.stats()
      .map(stats => ({
        stats,
        name: sourceLabel(stats.sourceTeam),
        freshness: describeFreshness(stats),
        age: describeAge(stats.minutesSinceLastEvent),
      }))
      .sort(
        (a, b) => Number(b.stats.stale) - Number(a.stats.stale) || a.name.localeCompare(b.name),
      ),
  );

  readonly lateCount = computed(() => this.stats().filter(stats => stats.stale).length);

  /** One line for every source: "Todos al día" or "1 de 2 atrasado". */
  readonly summaryLabel = computed(() => {
    const late = this.lateCount();
    if (late === 0) {
      return 'Todos al día';
    }
    return `${late} de ${this.stats().length} ${late === 1 ? 'atrasado' : 'atrasados'}`;
  });

  /** PAR-23 is global: the backend sends the same threshold in every source. */
  readonly thresholdMinutes = computed(
    () => this.stats()[0]?.thresholdMinutes ?? DEFAULT_THRESHOLD_MINUTES,
  );
}
