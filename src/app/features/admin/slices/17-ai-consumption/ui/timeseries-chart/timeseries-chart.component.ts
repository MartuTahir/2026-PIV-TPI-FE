import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericChart, GenericChartPoint } from '@2026-p4-fe/ui';

/**
 * Bar chart of the cost per period. The labels already carry the partial mark ("(parcial)"), so the
 * running period is told apart without color. The chart is decorative for screen readers beyond
 * its caption: the table below holds the same data and is its accessible alternative.
 */
@Component({
  selector: 'app-timeseries-chart',
  standalone: true,
  imports: [GenericChart],
  template: `
    <figure class="chart">
      <generic-chart type="bar" [data]="points()" [caption]="caption()" />
      @if (note()) {
        <figcaption class="note">{{ note() }}</figcaption>
      }
    </figure>
  `,
  styles: `
    .chart {
      margin: 0;
      display: grid;
      gap: 0.5rem;
    }

    .note {
      color: var(--tpi-text-secondary);
      font-size: 0.875rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimeseriesChartComponent {
  /** One bar per period, in the order the server sent them. */
  readonly points = input.required<GenericChartPoint[]>();

  /** Accessible name of the chart, e.g. "Costo por semana". */
  readonly caption = input.required<string>();

  /** Text under the chart: how to read it and where the exact figures are. */
  readonly note = input('');
}
