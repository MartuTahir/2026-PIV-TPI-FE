import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { CalibrationVerdict } from '../../data-access/calibration-run.models';

/** Spanish label shown for each verdict. */
const VERDICT_LABEL: Record<CalibrationVerdict, string> = {
  APPROVED: 'Aprobado',
  DISAPPROVE: 'Desaprobado',
  PENDING: 'En proceso',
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
  /** Verdict to render. */
  readonly verdict = input.required<CalibrationVerdict>();

  /** Spanish label for the verdict. */
  readonly label = computed(() => VERDICT_LABEL[this.verdict()]);

  /** Badge tone for the verdict. */
  readonly tone = computed<'cyan' | 'gold' | 'red' | 'green' | 'neutral'>(() => {
    switch (this.verdict()) {
      case 'APPROVED':
        return 'green';
      case 'DISAPPROVE':
        return 'red';
      case 'PENDING':
        return 'gold';
    }
  });
}
