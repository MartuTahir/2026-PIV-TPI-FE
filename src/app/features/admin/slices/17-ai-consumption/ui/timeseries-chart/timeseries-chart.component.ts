import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericProgress } from '@2026-p4-fe/ui';

/** One bar of the chart: a period with its cost. */
export interface TimeseriesBar {
  /** Period label, with "(parcial)" already appended to the running one. */
  readonly label: string;
  /** Cost as a number, only to size the bar; never shown. */
  readonly value: number;
  /** Cost formatted for display, from the exact decimal string. */
  readonly amount: string;
  readonly isPartial: boolean;
}

/** Sequence for the caption ids, so two charts on a page never share one. */
let nextChartId = 0;

// TODO(ui-kit): GenericChart draws every label and value at a fixed size in a 300×160 viewBox, so
// they overlap from about eight bars on (weeks over three months, any range of days). Until it can
// thin or rotate labels and format or hide values, the cost per period is drawn as one row per
// period composed with GenericProgress, which scales to any number of periods.
/**
 * Horizontal bar chart of the cost per period: one row per period with its label, a bar sized
 * against the most expensive period and the exact amount as text. The running period says
 * "(parcial)" in its label and uses another tone, so it is told apart without color. The bars are
 * hidden from screen readers: each row already reads as "label, amount".
 */
@Component({
  selector: 'app-timeseries-chart',
  standalone: true,
  imports: [GenericProgress],
  template: `
    <figure class="chart">
      <figcaption class="caption" [id]="captionId">{{ caption() }}</figcaption>
      <div class="frame">
        <ul class="bars" [attr.aria-labelledby]="captionId">
          @for (bar of bars(); track bar.label) {
            <li class="bar-row" [class.is-partial]="bar.isPartial">
              <span class="bar-label">{{ bar.label }}</span>
              <generic-progress
                class="bar-track"
                aria-hidden="true"
                size="sm"
                [value]="bar.value"
                [max]="max()"
                [tone]="bar.isPartial ? 'gold' : 'primary'"
              />
              <span class="bar-amount">{{ bar.amount }}</span>
            </li>
          }
        </ul>
      </div>
      @if (note()) {
        <p class="note">{{ note() }}</p>
      }
    </figure>
  `,
  styles: `
    .chart {
      margin: 0;
      display: grid;
      gap: 0.5rem;
    }

    .caption {
      font-weight: 600;
      color: var(--tpi-text);
    }

    /* The list shows every period at its full height: no inner scroll, the page scrolls instead. */
    .frame {
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
      padding: 0.5rem 0.75rem;
    }

    .bars {
      display: grid;
      gap: 0.375rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .bar-row {
      display: grid;
      grid-template-columns: minmax(7rem, 9rem) 1fr minmax(6.5rem, auto);
      gap: 0.75rem;
      align-items: center;
      min-height: 1.5rem;
    }

    .bar-label,
    .bar-amount {
      font-size: 0.875rem;
      color: var(--tpi-text);
      white-space: nowrap;
    }

    .bar-amount {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }

    .is-partial .bar-label {
      font-style: italic;
    }

    .note {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: 0.875rem;
    }

    @media (max-width: 32rem) {
      .bar-row {
        grid-template-columns: 1fr auto;
      }

      .bar-track {
        grid-column: 1 / -1;
        grid-row: 2;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimeseriesChartComponent {
  /** One bar per period, in the order the server sent them. */
  readonly bars = input.required<TimeseriesBar[]>();

  /** Visible title of the chart and name of its list of bars, e.g. "Costo por semana". */
  readonly caption = input.required<string>();

  /** Text under the chart: how to read it and where the exact figures are. */
  readonly note = input('');

  protected readonly captionId = `timeseries-chart-caption-${nextChartId++}`;

  /** Longest bar: the most expensive period. Never zero, so every bar has a valid scale. */
  protected readonly max = computed(() => Math.max(0, ...this.bars().map(bar => bar.value)) || 1);
}
