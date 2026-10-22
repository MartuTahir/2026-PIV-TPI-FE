import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { ArcadeTone, GenericBadge, GenericButtonStyle, GenericTooltip } from '@2026-p4-fe/ui';

import { SourceHealthStatus, SourceIngestionStats } from '../../data-access/ingestion-event.model';

/** Error ratio, in percent, above which the backend flags a source as DEGRADED. */
export const DEGRADED_ERROR_PERCENT = 5;

/** Order of the sources on screen: late or silent first, then with errors, then healthy. */
const ATTENTION_ORDER: Readonly<Record<SourceHealthStatus, number>> = {
  STALE: 0,
  DEGRADED: 1,
  HEALTHY: 2,
};

/** Health light of a source; the label always carries text, never color alone. */
export interface SourceHealthBadge {
  tone: ArcadeTone;
  label: string;
  /** The rule behind the state, in plain words, for the tooltip. */
  detail: string;
}

/**
 * Health of a source as the backend sends it. An older backend sends none: then it is derived
 * from the freshness alone, so a late source, or one that never published, is STALE.
 */
export function sourceHealth(stats: SourceIngestionStats): SourceHealthStatus {
  const sent = stats.healthStatus;
  // An unknown value on the wire is ignored rather than shown as an undefined state.
  if (sent !== undefined && Object.hasOwn(ATTENTION_ORDER, sent)) {
    return sent;
  }
  return stats.stale || stats.minutesSinceLastEvent === null ? 'STALE' : 'HEALTHY';
}

/** Position of a state in the list: the ones that need attention first. */
export function attentionRank(status: SourceHealthStatus): number {
  return ATTENTION_ORDER[status];
}

/**
 * Two decimals at most: the backend compares the ratio rounded to four decimals with 0.05, so
 * fewer decimals would show "5 %" beside a light that says "more than 5 %".
 */
const PERCENT_FORMAT = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });

/** Error ratio (0 to 1) as a percentage with at most two decimals, e.g. "5,01 %". */
export function formatErrorRatio(ratio: number): string {
  return `${PERCENT_FORMAT.format(ratio * 100)} %`;
}

/** Maps the health of a source to its light: tone, short label and the rule behind it. */
export function describeHealth(stats: SourceIngestionStats): SourceHealthBadge {
  const status = sourceHealth(stats);
  const threshold = stats.thresholdMinutes;
  if (status === 'STALE') {
    return stats.minutesSinceLastEvent === null
      ? {
          tone: 'gold',
          label: 'Sin eventos',
          detail: 'Sin eventos: esta fuente todavía no publicó ningún evento.',
        }
      : {
          tone: 'gold',
          label: 'Atrasado',
          detail: `Atrasado: más de ${threshold} min sin recibir eventos.`,
        };
  }
  if (status === 'DEGRADED') {
    return {
      tone: 'danger',
      label: 'Con errores',
      detail: `Con errores: más del ${DEGRADED_ERROR_PERCENT} % de los eventos recibidos fallaron (histórico).`,
    };
  }
  // Without the error ratio (older backend) the light only knows about freshness.
  const errors =
    typeof stats.errorRatio === 'number'
      ? ` y no más del ${DEGRADED_ERROR_PERCENT} % de sus eventos fallaron`
      : '';
  return {
    tone: 'success',
    label: 'Al día',
    detail: `Al día: recibió eventos en los últimos ${threshold} min${errors}.`,
  };
}

/**
 * Health light of one source (HU21): the state in words inside a kit badge, and the rule behind
 * it in a tooltip. The badge sits in a quiet kit button so the tooltip opens on hover, keyboard focus
 * and touch (a tap focuses it); Escape closes it. While it is open, the kit also links it to the
 * button as its accessible description.
 */
@Component({
  selector: 'app-source-health-badge',
  standalone: true,
  imports: [GenericBadge, GenericButtonStyle, GenericTooltip],
  template: `
    <generic-tooltip [text]="health().detail" position="bottom">
      <!-- Safari does not focus a tapped button by itself: focusing it opens the tooltip on touch. -->
      <button
        #trigger
        genericButton
        variant="quiet"
        size="sm"
        type="button"
        class="trigger"
        (click)="trigger.focus()"
      >
        <generic-badge [tone]="health().tone" appearance="soft" size="sm">
          {{ health().label }}
        </generic-badge>
      </button>
    </generic-tooltip>
  `,
  styleUrl: './source-health-badge.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SourceHealthBadgeComponent {
  readonly stats = input.required<SourceIngestionStats>();

  readonly health = computed(() => describeHealth(this.stats()));
}
