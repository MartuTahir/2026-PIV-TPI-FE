import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { SystemSettingsService } from '../../../../../../core/config/system-settings';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import {
  CalibrationVerdictView,
  toVerdictView,
} from '../../data-access/calibration-verdict.models';

// The task was planned as an "automatic switch" banner, but llm-service never activates a model
// on its own (T07 contract: activation is always explicit). So the banner raises the out of
// tolerance verdict and hands the switch to the admin, who confirms it in the switch modal.
/**
 * Banner shown while the active evaluator is out of tolerance (#284). It says which PAR-14 limit
 * was crossed and offers to review the reserve models; nothing is switched without the admin.
 */
@Component({
  selector: 'app-calibration-alert-banner',
  imports: [GenericButton, GenericCallout, TPipe],
  template: `
    @if (visible()) {
      <!-- Empty kit title: its default "Error" fails WCAG AA contrast on the dark theme. -->
      <generic-callout tone="danger" [title]="''">
        <p role="alert">
          <strong>{{ 'admin.calibration.verdict.outOfToleranceTitle' | t }}</strong>
          {{ crossedLimits() }} {{ 'admin.calibration.verdict.outOfToleranceBody' | t }}
        </p>
        <generic-button variant="ghost" size="sm" (click)="reviewReserves.emit()">
          {{ 'admin.calibration.verdict.reviewReserves' | t }}
        </generic-button>
      </generic-callout>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationAlertBannerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly systemSettings = inject(SystemSettingsService);

  /** Verdict of the last run of the active evaluator. */
  readonly view = input.required<CalibrationVerdictView>();

  /** Emits when the admin asks to see the models a switch can go to. */
  readonly reviewReserves = output<void>();

  private readonly resolvedView = computed<CalibrationVerdictView>(() => {
    this.i18n.lang();
    const current = this.view();
    if (current.run === undefined || current.tolerance === undefined) {
      return current;
    }
    return toVerdictView(
      current.run,
      current.tolerance,
      this.i18n,
      this.systemSettings.settings().numberLocale,
    );
  });

  readonly visible = computed(() => this.resolvedView().verdict === 'OUT_OF_TOLERANCE');

  /** "Error promedio: 6,2 puntos (máximo 5 puntos)." for each crossed limit. */
  readonly crossedLimits = computed(() =>
    this.resolvedView()
      .measures.filter(measure => measure.exceeded)
      .map(measure => `${measure.label}: ${measure.value} (${measure.limit}).`)
      .join(' '),
  );
}
