import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { CalibrationVerdictView } from '../../data-access/calibration-verdict.models';

/**
 * Calibration verdict of the active evaluator model (#284): the verdict in words with its tone,
 * what it means, and each error of the last run next to its PAR-14 limit. The crossed limit is
 * marked in words too, so the indicator never depends on the color.
 */
@Component({
  selector: 'app-calibration-verdict',
  imports: [GenericBadge],
  template: `
    <section class="calibration-verdict" aria-labelledby="calibration-verdict-title">
      <header class="head">
        <h3 id="calibration-verdict-title">Calibración del evaluador activo</h3>
        <generic-badge [tone]="view().tone">{{ view().label }}</generic-badge>
      </header>
      <p class="summary">{{ view().summary }}</p>
      @if (view().measures.length > 0) {
        <dl class="measures">
          @for (measure of view().measures; track measure.label) {
            <div class="measure" [class.exceeded]="measure.exceeded">
              <dt>{{ measure.label }}</dt>
              <dd>
                {{ measure.value }}
                <span class="limit">({{ measure.limit }})</span>
                @if (measure.exceeded) {
                  <span class="exceeded-note">supera el límite</span>
                }
              </dd>
            </div>
          }
        </dl>
      }
    </section>
  `,
  styles: `
    .calibration-verdict {
      display: grid;
      gap: 0.5rem;
    }

    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }

    h3 {
      margin: 0;
      font-size: 1rem;
    }

    .summary {
      margin: 0;
      color: var(--tpi-text-secondary);
    }

    .measures {
      display: flex;
      flex-wrap: wrap;
      gap: 1.5rem;
      margin: 0;
    }

    dt {
      font-size: 0.85rem;
      color: var(--tpi-text-secondary);
    }

    dd {
      margin: 0;
      font-weight: 600;
    }

    .limit {
      font-weight: 400;
      color: var(--tpi-text-secondary);
    }

    .exceeded dd,
    .exceeded-note {
      color: var(--tpi-danger);
    }

    .exceeded-note {
      display: block;
      font-size: 0.85rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationVerdictComponent {
  /** Verdict of the last run, already worked out by the page. */
  readonly view = input.required<CalibrationVerdictView>();
}
