import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { GovernanceSeverity } from '../../data-access/ia-governance.models';

/** Spanish label shown to the recipient for each severity. */
const SEVERITY_LABELS: Record<GovernanceSeverity, string> = {
  ADVERTENCIA: 'Advertencia',
  CRITICA: 'Crítica',
};

/** Badge tone per severity: a critical alert must read as such at a glance. */
const SEVERITY_TONES: Record<GovernanceSeverity, 'danger' | 'gold'> = {
  ADVERTENCIA: 'gold',
  CRITICA: 'danger',
};

/**
 * Severity badge of an AI-governance alert (G02 HU2/6, T06).
 *
 * Presentational only: it maps the severity the backend sends to the tone and
 * the label the recipient reads, and holds no knowledge of where it came from.
 */
@Component({
  selector: 'app-alert-severity-badge',
  standalone: true,
  imports: [GenericBadge],
  template: `
    <generic-badge
      [tone]="tone()"
      appearance="soft"
      size="sm"
      [attr.aria-label]="'Severidad: ' + label()"
    >
      {{ label() }}
    </generic-badge>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertSeverityBadgeComponent {
  /** Severity reported by the backend. */
  readonly severity = input.required<GovernanceSeverity>();

  /** Badge tone matching the severity. */
  readonly tone = computed(() => SEVERITY_TONES[this.severity()]);

  /** Spanish label matching the severity. */
  readonly label = computed(() => SEVERITY_LABELS[this.severity()]);
}
