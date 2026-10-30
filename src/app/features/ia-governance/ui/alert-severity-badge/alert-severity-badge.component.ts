import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { GovernanceSeverity } from '../../data-access/ia-governance.models';

/** i18n key of the label shown to the recipient for each severity. */
const SEVERITY_LABELS: Record<GovernanceSeverity, string> = {
  ADVERTENCIA: 'iaGovernance.alerts.severity.ADVERTENCIA',
  CRITICA: 'iaGovernance.alerts.severity.CRITICA',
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
  imports: [GenericBadge, TPipe],
  template: `
    <generic-badge
      [tone]="tone()"
      appearance="soft"
      size="sm"
      [attr.aria-label]="'iaGovernance.alerts.severity.label' | t: { severity: label() }"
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

  private readonly i18n = inject(I18nPort);

  /** Label matching the severity, in the language of the app. */
  readonly label = computed(() => {
    this.i18n.lang();
    return this.i18n.t(SEVERITY_LABELS[this.severity()]);
  });
}
