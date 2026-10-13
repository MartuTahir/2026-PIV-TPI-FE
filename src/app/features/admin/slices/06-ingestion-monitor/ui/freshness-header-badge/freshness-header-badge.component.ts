import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { ArcadeTone, GenericBadge, GenericTooltip } from '@2026-p4-fe/ui';

import { SourceIngestionStats } from '../../data-access/ingestion-event.model';
import { sourceLabel } from '../../data-access/ingestion-labels';

/** Threshold assumed when the backend does not send one (PAR-23 default). */
export const DEFAULT_THRESHOLD_MINUTES = 15;

/** Delayed sources named in the tooltip before summarizing the rest as "y N más". */
export const MAX_LISTED_SOURCES = 3;

/** Overall freshness shown in a report header; the label always carries text, never color alone. */
export interface FreshnessHeaderStatus {
  tone: ArcadeTone;
  label: string;
  /** Detail shown in the tooltip: which sources are behind and the threshold. */
  detail: string;
}

/**
 * Collapses the per-source freshness (HU10) into a single header status.
 * The data is stale when at least one source is stale; the minutes shown are
 * those of the most delayed source. A source that never published counts as
 * stale, as the backend already flags it.
 *
 * When the latest reload failed the stats on screen are old, so the status
 * turns neutral instead of keeping a green "synced" for data that could not
 * be refreshed; the last known status stays in the detail.
 */
export function summarizeFreshness(
  stats: SourceIngestionStats[],
  refreshFailed = false,
): FreshnessHeaderStatus {
  const status = summarizeStats(stats);
  if (!refreshFailed) {
    return status;
  }
  return {
    tone: 'neutral',
    label: 'Sin actualizar',
    detail: `No se pudo actualizar la frescura. Último estado conocido: ${status.label}.`,
  };
}

/** Status of the stats as they were received, regardless of the reload outcome. */
function summarizeStats(stats: SourceIngestionStats[]): FreshnessHeaderStatus {
  if (stats.length === 0) {
    return {
      tone: 'neutral',
      label: 'Sin datos de frescura',
      detail: 'Todavía no hay fuentes de ingesta registradas.',
    };
  }

  // PAR-23 is a single global parameter: the backend sends the same threshold
  // in every source, so the first one stands for all of them.
  const thresholdMinutes = stats[0]?.thresholdMinutes ?? DEFAULT_THRESHOLD_MINUTES;
  const staleSources = stats.filter(source => source.stale);
  if (staleSources.length === 0) {
    return {
      tone: 'green',
      label: '✓ Datos sincronizados',
      detail: `Todas las fuentes recibieron eventos en los últimos ${thresholdMinutes} min.`,
    };
  }

  const delays = staleSources.map(source => source.minutesSinceLastEvent).filter(isKnownMinutes);
  const label =
    delays.length > 0
      ? `⚠ Datos desactualizados: hace ${Math.max(...delays)} min`
      : '⚠ Datos desactualizados: sin eventos recibidos';
  return {
    tone: 'gold',
    label,
    detail: `Sin datos recientes de ${listDelayedSources(staleSources)}. Umbral: ${thresholdMinutes} min.`,
  };
}

/** Guards against a partial payload: `undefined` or `NaN` minutes count as unknown. */
function isKnownMinutes(minutes: number | null | undefined): minutes is number {
  return typeof minutes === 'number' && !Number.isNaN(minutes);
}

/** Names the first delayed sources and summarizes the rest, so the tooltip stays short. */
function listDelayedSources(sources: SourceIngestionStats[]): string {
  const listed = sources.slice(0, MAX_LISTED_SOURCES).map(describeDelay).join(', ');
  const remaining = sources.length - MAX_LISTED_SOURCES;
  return remaining > 0 ? `${listed} y ${remaining} más` : listed;
}

/** Describes how far behind a single stale source is. */
function describeDelay(source: SourceIngestionStats): string {
  return isKnownMinutes(source.minutesSinceLastEvent)
    ? `${sourceLabel(source.sourceTeam)} (hace ${source.minutesSinceLastEvent} min)`
    : `${sourceLabel(source.sourceTeam)} (sin eventos)`;
}

/**
 * Freshness badge for report headers (HU10): green when every source is up to
 * date, yellow with the delay when any of them is stale, neutral when the
 * latest reload failed.
 *
 * The badge sits in a plain button so it is focusable on keyboard and touch;
 * its visible text is the accessible name and the detail is its description.
 * The tooltip opens on hover or focus and Escape dismisses it (WCAG 1.4.13)
 * until the pointer or the focus comes back.
 */
@Component({
  selector: 'app-freshness-header-badge',
  standalone: true,
  imports: [GenericBadge, GenericTooltip],
  template: `
    <generic-tooltip
      [text]="status().detail"
      [disabled]="dismissed()"
      position="bottom"
      (mouseenter)="dismissed.set(false)"
      (focusin)="dismissed.set(false)"
    >
      <button
        type="button"
        class="trigger"
        [attr.aria-describedby]="detailId"
        (keydown.escape)="dismissed.set(true)"
      >
        <generic-badge [tone]="status().tone">{{ status().label }}</generic-badge>
      </button>
    </generic-tooltip>
    <span class="visually-hidden" [id]="detailId">{{ status().detail }}</span>
  `,
  styles: [
    `
      :host {
        display: inline-block;
      }

      .trigger {
        display: inline-block;
        padding: 0;
        border: 0;
        border-radius: 2px;
        background: none;
        font: inherit;
        color: inherit;
        cursor: default;
      }

      .trigger:focus-visible {
        outline: 2px solid var(--accent-secondary);
        outline-offset: 2px;
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FreshnessHeaderBadgeComponent {
  private static nextId = 0;

  readonly stats = input.required<SourceIngestionStats[]>();
  /** True when the latest reload failed and `stats` are the last ones that loaded. */
  readonly refreshFailed = input(false);

  readonly status = computed(() => summarizeFreshness(this.stats(), this.refreshFailed()));
  /** True after Escape hides the tooltip; hovering or focusing again shows it. */
  readonly dismissed = signal(false);
  readonly detailId = `freshness-detail-${FreshnessHeaderBadgeComponent.nextId++}`;
}
