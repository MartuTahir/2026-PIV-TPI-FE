import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DatePipe } from '@angular/common';

import {
  ArcadeTone,
  GenericBadge,
  GenericCard,
  GenericEmptyState,
  GenericStat,
} from '@2026-p4-fe/ui';

import { SourceIngestionStats } from '../../data-access/ingestion-event.model';

/** Freshness badge content; the label always carries text, never color alone. */
export interface FreshnessBadge {
  tone: ArcadeTone;
  label: string;
}

/** Stats of a single source enriched with its freshness badge. */
export interface SourceSummaryCard {
  stats: SourceIngestionStats;
  freshness: FreshnessBadge;
}

/**
 * Maps the backend freshness flags of a source to a textual badge. A source
 * that never published is stale for the backend, so it shares the gold tone
 * of the header badge.
 */
export function describeFreshness(stats: SourceIngestionStats): FreshnessBadge {
  if (stats.minutesSinceLastEvent === null) {
    return { tone: 'gold', label: 'Sin eventos' };
  }
  if (stats.stale) {
    return {
      tone: 'gold',
      label: `Desactualizado · ${stats.minutesSinceLastEvent} min (umbral ${stats.thresholdMinutes} min)`,
    };
  }
  return { tone: 'success', label: `Al día · hace ${stats.minutesSinceLastEvent} min` };
}

/**
 * Presentational per-source summary (S7, HU08/HU10): last event, freshness
 * badge and processed / duplicate / dead-lettered counters.
 */
@Component({
  selector: 'app-ingestion-summary-panel',
  standalone: true,
  imports: [DatePipe, GenericBadge, GenericCard, GenericEmptyState, GenericStat],
  template: `
    @if (cards().length === 0) {
      <generic-empty-state
        title="Sin fuentes de ingesta"
        description="El backend no informó ninguna fuente de eventos."
      />
    } @else {
      <div class="summary-grid">
        @for (card of cards(); track card.stats.sourceTeam) {
          <generic-card>
            <div class="source-card">
              <header class="source-header">
                <h3>{{ card.stats.sourceTeam }}</h3>
                <generic-badge [tone]="card.freshness.tone" size="sm">
                  {{ card.freshness.label }}
                </generic-badge>
              </header>
              <p class="last-event">
                Último evento:
                @if (card.stats.lastEventAt) {
                  {{ card.stats.lastEventAt | date: 'dd/MM/yyyy HH:mm:ss' }}
                } @else {
                  —
                }
                · se espera al menos uno cada {{ card.stats.thresholdMinutes }} min (PAR-23).
              </p>
              <div class="counters">
                <generic-stat
                  label="Procesados"
                  [value]="card.stats.eventsProcessed"
                  tone="success"
                />
                <generic-stat
                  label="Duplicados"
                  [value]="card.stats.duplicatesDiscarded"
                  tone="neutral"
                />
                <generic-stat
                  label="En DLT"
                  [value]="card.stats.deadLettered"
                  [tone]="card.stats.deadLettered > 0 ? 'danger' : 'neutral'"
                />
              </div>
            </div>
          </generic-card>
        }
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .summary-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
        gap: 1rem;
      }

      .source-card {
        display: grid;
        gap: 0.75rem;
      }

      .source-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
      }

      .source-header h3 {
        margin: 0;
      }

      .last-event {
        margin: 0;
        color: var(--tpi-text-secondary);
      }

      .counters {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0.5rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionSummaryPanelComponent {
  readonly stats = input.required<SourceIngestionStats[]>();

  readonly cards = computed<SourceSummaryCard[]>(() =>
    this.stats().map(stats => ({ stats, freshness: describeFreshness(stats) })),
  );
}
