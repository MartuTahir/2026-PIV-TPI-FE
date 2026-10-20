import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericProgress } from '@2026-p4-fe/ui';

/** One bar of the chart: a period and its cost. */
export interface TimeseriesBar {
  /** Stable identity of the period (its start date). */
  readonly key: string;
  /** Period label, with "(parcial)" or "(recortado)" already appended when it is incomplete. */
  readonly label: string;
  /** Cost as a number, only to size the bar; never shown. */
  readonly value: number;
  /** Cost formatted for display, rounded to the cent. */
  readonly amount: string;
  /**
   * The period does not count all its days: it is still running, or the range cuts it. It is told
   * apart by the label and the italics, the tone only repeats it.
   */
  readonly isIncomplete: boolean;
}

/** One entry of the legend: a state of the periods, its color and what it means. */
export interface TimeseriesLegendItem {
  /** Stable identity of the state, e.g. `closed` or `clipped`. */
  readonly key: string;
  /** Name of the state, the same word the label of a period carries, e.g. "Recortado". */
  readonly label: string;
  /** What the state means for the amount of the period. */
  readonly description: string;
  /** Drawn with the tone of an incomplete period (gold) instead of the closed one. */
  readonly isIncomplete: boolean;
}

// Rows on purpose, not GenericChart: its bars draw every label and value at a fixed size in a
// 300×160 viewBox, so they overlap from about eight bars on (weeks over three months, any range of
// days), and its accessible name reads every point in one go. One row per period composed with
// GenericProgress scales to any number of periods and reads as "label, amount" one row at a time,
// so the team kept it as the design of this screen (ui-kit#84, where the kit takes the "summary
// only, detail by the consumer" option for many columns).
/**
 * Horizontal bar chart of the cost per period: one row per period with its label, a bar sized
 * against `scale` and the amount rounded to the cent. It is for comparing the periods at a glance:
 * the exact figures of each one live in the table view of the page, so the rows carry no detail of
 * their own (the note above the bars says where to find them). The heading lives in the page and
 * names the list through `labelledBy`. The bars are hidden from screen readers: each row already
 * reads as "label, amount". Above the bars, the legend names each color and what the state means
 * (WCAG 1.4.1): the color only repeats the word the label of the period already carries.
 */
@Component({
  selector: 'app-timeseries-chart',
  standalone: true,
  imports: [GenericProgress],
  template: `
    <div class="chart">
      @if (note()) {
        <p class="note">{{ note() }}</p>
      }
      @if (legend().length) {
        <ul class="legend" role="list" [attr.aria-label]="legendLabel() || null">
          @for (item of legend(); track item.key) {
            <li class="legend-item">
              <!-- Same fill tokens GenericProgress paints the bars with; the text carries the meaning. -->
              <span
                class="legend-swatch"
                [class.is-incomplete]="item.isIncomplete"
                aria-hidden="true"
              ></span>
              <span class="legend-text">
                <span class="legend-term">{{ item.label }}</span>
                {{ item.description }}
              </span>
            </li>
          }
        </ul>
      }
      <!-- role="list": Safari/VoiceOver drops the list semantics of a list without bullets. -->
      <ul class="bars" role="list" [attr.aria-labelledby]="labelledBy() || null">
        @for (bar of bars(); track bar.key) {
          <li class="bar-row" [class.is-incomplete]="bar.isIncomplete">
            <span class="bar-label">{{ bar.label }}</span>
            <generic-progress
              class="bar-track"
              aria-hidden="true"
              size="sm"
              [value]="bar.value"
              [max]="max()"
              [tone]="bar.isIncomplete ? 'gold' : 'primary'"
            />
            <span class="bar-amount">{{ bar.amount }}</span>
          </li>
        }
      </ul>
    </div>
  `,
  styles: `
    .chart {
      display: grid;
      gap: 0.75rem;
    }

    .note {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-ui);
    }

    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .legend-item {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
      max-width: 36rem;
      font-size: var(--fs-ui);
      color: var(--tpi-text-secondary);
    }

    .legend-term {
      font-weight: 600;
      color: var(--tpi-text);
    }

    /* A short piece of a bar, as GenericProgress draws it: the closed tone, or gold when incomplete. */
    .legend-swatch {
      flex: none;
      align-self: center;
      width: 1.5rem;
      height: 8px;
      border: 1px solid var(--tpi-border);
      background: var(--accent-primary-fill);
    }

    .legend-swatch.is-incomplete {
      background: var(--accent-gold-fill);
    }

    :host-context([data-appearance='sober']) .legend-swatch {
      border-radius: var(--radius-pill);
    }

    /* The list shows every period of the page at its full height: no inner scroll. */
    .bars {
      display: grid;
      margin: 0;
      padding: 0.25rem 0;
      list-style: none;
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
    }

    .bar-row {
      display: grid;
      grid-template-columns: minmax(6.5rem, 9rem) minmax(0, 1fr) minmax(5.5rem, auto);
      gap: 0.25rem 0.75rem;
      align-items: center;
      padding: 0.5rem 0.75rem;
    }

    .bar-row + .bar-row {
      border-top: 1px solid var(--tpi-border);
    }

    /* Helps the eye follow a row across the wide bar, from the period to its amount. */
    .bar-row:hover {
      background: var(--tpi-surface);
    }

    .bar-label,
    .bar-amount {
      font-size: var(--fs-ui);
      color: var(--tpi-text);
    }

    /* A long label ("sept 2026 (recortado)", or any with larger text) wraps inside its column
       instead of running over the bar (WCAG 1.4.4, 1.4.10). */
    .bar-label {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .bar-amount {
      white-space: nowrap;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }

    .is-incomplete .bar-label {
      font-style: italic;
      color: var(--tpi-text-secondary);
    }

    @media (max-width: 32rem) {
      .bar-row {
        grid-template-columns: minmax(0, 1fr) auto;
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
  /** One bar per period on screen, in the order the server sent them. */
  readonly bars = input.required<TimeseriesBar[]>();

  /** Id of the heading that names the chart, e.g. the page's "Costo por semana". */
  readonly labelledBy = input('');

  /** Text above the bars: how to read them and where the exact figures are. */
  readonly note = input('');

  /** States of the periods in the data, with their color; empty draws no legend. */
  readonly legend = input<readonly TimeseriesLegendItem[]>([]);

  /** Accessible name of the legend, e.g. "Referencias del gráfico". */
  readonly legendLabel = input('');

  /**
   * Value of a full bar. A paged chart passes the most expensive period of the whole range, so a
   * bar keeps its length from page to page; by default it is the longest bar shown.
   */
  readonly scale = input<number | undefined>(undefined);

  /** Value of a full bar. Never zero, so every bar has a valid scale. */
  protected readonly max = computed(
    () => (this.scale() ?? Math.max(0, ...this.bars().map(bar => bar.value))) || 1,
  );
}
