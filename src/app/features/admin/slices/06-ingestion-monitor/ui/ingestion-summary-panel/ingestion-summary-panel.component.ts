import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericCard, GenericEmptyState, GenericIcon } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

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
 * processed / duplicate / failed counters. A card links to that source's events.
 */
@Component({
  selector: 'app-ingestion-summary-panel',
  standalone: true,
  imports: [
    GenericCard,
    GenericEmptyState,
    GenericIcon,
    RouterLink,
    SourceHealthBadgeComponent,
    TPipe,
  ],
  template: `
    @if (cards().length === 0) {
      <generic-empty-state
        [title]="'admin.backoffice.ingestion.summary.emptyTitle' | t"
        [description]="'admin.backoffice.ingestion.summary.emptyDescription' | t"
      />
    } @else {
      <p class="sources-summary" [class.needs-attention]="attentionCount() > 0" aria-live="polite">
        {{ summaryLabel() }}
      </p>

      <!-- The card opens through its link, stretched over the whole card; the health light
           stays above it as its own control, since a tooltip trigger cannot sit inside a link. -->
      <ul class="source-grid">
        @for (card of cards(); track card.stats.sourceTeam) {
          <li class="source-card">
            <generic-card padding="md">
              <div class="source-body">
                <span class="source-top">
                  <a
                    class="source-open"
                    [routerLink]="['/admin/ingestion', card.stats.sourceTeam]"
                    [attr.aria-label]="
                      'admin.backoffice.ingestion.summary.openSource' | t: { name: card.name }
                    "
                  >
                    <span class="source-name">{{ card.name }}</span>
                  </a>
                  <app-source-health-badge class="source-health" [stats]="card.stats" />
                </span>
                <time class="last-event" [attr.datetime]="card.stats.lastEventAt">
                  {{ 'admin.backoffice.ingestion.summary.lastEvent' | t: { age: card.age } }}
                </time>
                @if (card.eventsLastHour !== null || card.errorRatio !== null) {
                  <span class="counters">
                    @if (card.eventsLastHour !== null) {
                      <span>
                        <b>{{ card.eventsLastHour }}</b>
                        {{ 'admin.backoffice.ingestion.summary.lastHour' | t }}
                      </span>
                    }
                    @if (card.errorRatio !== null) {
                      <span [class.has-dead-letters]="card.health === 'DEGRADED'">
                        <b>{{ card.errorRatio }}</b>
                        {{ 'admin.backoffice.ingestion.summary.errorRatio' | t }}
                      </span>
                    }
                  </span>
                }
                <span class="counters">
                  <span>
                    <b>{{ card.stats.eventsProcessed }}</b>
                    {{ 'admin.backoffice.ingestion.summary.processed' | t }}
                  </span>
                  <span>
                    <b>{{ card.stats.duplicatesDiscarded }}</b>
                    {{ 'admin.backoffice.ingestion.summary.duplicates' | t }}
                  </span>
                  <span class="dead-letters" [class.has-dead-letters]="card.stats.deadLettered > 0">
                    <b>{{ card.stats.deadLettered }}</b>
                    {{ 'admin.backoffice.ingestion.summary.deadLettered' | t }}
                  </span>
                </span>
                <span class="open-hint" aria-hidden="true">
                  {{ 'admin.backoffice.ingestion.summary.openHint' | t }}
                  <generic-icon name="arrow-right" [size]="16" />
                </span>
              </div>
            </generic-card>
          </li>
        }
      </ul>

      <p class="threshold-note">
        {{
          'admin.backoffice.ingestion.summary.thresholdNote' | t: { minutes: thresholdMinutes() }
        }}
        {{ 'admin.backoffice.ingestion.summary.deadLetteredNote' | t }}
      </p>
    }
  `,
  styleUrl: './ingestion-summary-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionSummaryPanelComponent {
  private readonly i18n = inject(I18nPort);

  readonly stats = input.required<SourceIngestionStats[]>();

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
    const key = 'admin.backoffice.ingestion.summary.';
    if (late === 0 && degraded === 0) {
      return this.i18n.t(key + 'allOnTime');
    }
    if (degraded === 0) {
      return this.i18n.t(key + (late === 1 ? 'lateOne' : 'lateMany'), { late, total });
    }
    if (late === 0) {
      return this.i18n.t(key + 'degraded', { degraded, total });
    }
    return this.i18n.t(key + (late === 1 ? 'lateOneAndDegraded' : 'lateManyAndDegraded'), {
      late,
      total,
      degraded,
    });
  });

  /** PAR-23 is global: the backend sends the same threshold in every source. */
  readonly thresholdMinutes = computed(
    () => this.stats()[0]?.thresholdMinutes ?? DEFAULT_THRESHOLD_MINUTES,
  );
}
