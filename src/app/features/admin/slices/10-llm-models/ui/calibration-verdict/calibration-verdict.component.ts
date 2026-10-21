import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { SystemSettingsService } from '../../../../../../core/config/system-settings';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import {
  CalibrationVerdictView,
  toVerdictView,
} from '../../data-access/calibration-verdict.models';

/**
 * Calibration verdict of the active evaluator model (#284): the verdict in words with its tone,
 * what it means, and each error of the last run next to its PAR-14 limit. The crossed limit is
 * marked in words too, so the indicator never depends on the color.
 */
@Component({
  selector: 'app-calibration-verdict',
  imports: [GenericBadge, TPipe],
  template: `
    <section class="calibration-verdict" aria-labelledby="calibration-verdict-title">
      <header class="head">
        <h3 id="calibration-verdict-title">{{ 'admin.calibration.verdict.title' | t }}</h3>
        <generic-badge [tone]="resolvedView().tone">{{ resolvedView().label }}</generic-badge>
      </header>
      <p class="summary">{{ resolvedView().summary }}</p>
      @if (resolvedView().measures.length > 0) {
        <dl class="measures">
          @for (measure of resolvedView().measures; track measure.label) {
            <div class="measure" [class.exceeded]="measure.exceeded">
              <dt>{{ measure.label }}</dt>
              <dd>
                {{ measure.value }}
                <span class="limit">({{ measure.limit }})</span>
                @if (measure.exceeded) {
                  <span class="exceeded-note">
                    {{ 'admin.calibration.verdict.exceedsLimit' | t }}
                  </span>
                }
              </dd>
            </div>
          }
        </dl>
      }
    </section>
  `,
  styleUrl: './calibration-verdict.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationVerdictComponent {
  private readonly i18n = inject(I18nPort);
  private readonly systemSettings = inject(SystemSettingsService);

  /** Verdict of the last run, already worked out by the page. */
  readonly view = input.required<CalibrationVerdictView>();

  /** Re-evaluates the verdict texts and numbers when the active language or SYS-04 changes. */
  readonly resolvedView = computed<CalibrationVerdictView>(() => {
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
}
