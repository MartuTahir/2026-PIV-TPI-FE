import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { CalibrationVerdictView } from '../../data-access/calibration-verdict.models';

// The task was planned as an "automatic switch" banner, but llm-service never activates a model
// on its own (T07 contract: activation is always explicit). So the banner raises the out of
// tolerance verdict and hands the switch to the admin, who confirms it in the switch modal.
/**
 * Banner shown while the active evaluator is out of tolerance (#284). It says which PAR-14 limit
 * was crossed and offers to review the reserve models; nothing is switched without the admin.
 */
@Component({
  selector: 'app-calibration-alert-banner',
  imports: [GenericButton, GenericCallout],
  template: `
    @if (visible()) {
      <!-- Empty kit title: its default "Error" fails WCAG AA contrast on the dark theme. -->
      <generic-callout tone="danger" [title]="''">
        <p role="alert">
          <strong>Evaluador fuera de tolerancia.</strong>
          {{ crossedLimits() }} El modelo sigue activo: elegí un modelo de reserva y conmutalo desde
          la lista.
        </p>
        <generic-button variant="ghost" size="sm" (click)="reviewReserves.emit()">
          Ver modelos de reserva
        </generic-button>
      </generic-callout>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationAlertBannerComponent {
  /** Verdict of the last run of the active evaluator. */
  readonly view = input.required<CalibrationVerdictView>();

  /** Emits when the admin asks to see the models a switch can go to. */
  readonly reviewReserves = output<void>();

  readonly visible = computed(() => this.view().verdict === 'OUT_OF_TOLERANCE');

  /** "Error promedio: 6,2 puntos (máximo 5 puntos)." for each crossed limit. */
  readonly crossedLimits = computed(() =>
    this.view()
      .measures.filter(measure => measure.exceeded)
      .map(measure => `${measure.label}: ${measure.value} (${measure.limit}).`)
      .join(' '),
  );
}
