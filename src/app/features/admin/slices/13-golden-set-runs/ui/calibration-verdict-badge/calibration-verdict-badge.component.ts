import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

/**
 * Spanish label for each known verdict. Both the Backoffice facade vocabulary
 * (`APPROVED` / `DISAPPROVE`) and T07's calibration vocabulary (`PASSED` /
 * `FAILED`, plus the run states) are mapped, so a verdict the badge does not
 * know still renders its raw value with a neutral tone.
 */
const VERDICT_LABEL: Record<string, string> = {
  APPROVED: 'Aprobado',
  PASSED: 'Aprobado',
  DISAPPROVE: 'Desaprobado',
  FAILED: 'Desaprobado',
  ERROR: 'Con error',
  PENDING: 'En proceso',
  RUNNING: 'En proceso',
  QUEUED: 'En cola',
  CANCELLED: 'Cancelada',
};

/**
 * Presentational badge that renders a calibration verdict with a tone and a
 * Spanish label, mirroring the LLM status badge of the models slice.
 */
@Component({
  selector: 'app-calibration-verdict-badge',
  standalone: true,
  imports: [GenericBadge],
  template: `
    <generic-badge [tone]="tone()">{{ label() }}</generic-badge>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationVerdictBadgeComponent {
  /** Verdict to render; any string so an unmapped backend value still shows. */
  readonly verdict = input.required<string>();

  /** Spanish label for the verdict, falling back to the raw value. */
  readonly label = computed(() => VERDICT_LABEL[this.verdict()] ?? this.verdict());

  /** Badge tone for the verdict, neutral when the value is unknown. */
  readonly tone = computed<'gold' | 'danger' | 'success' | 'neutral'>(() => {
    switch (this.verdict()) {
      case 'APPROVED':
      case 'PASSED':
        return 'success';
      case 'DISAPPROVE':
      case 'FAILED':
      case 'ERROR':
        return 'danger';
      case 'PENDING':
      case 'RUNNING':
      case 'QUEUED':
        return 'gold';
      default:
        return 'neutral';
    }
  });
}
