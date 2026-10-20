import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericStat } from '@2026-p4-fe/ui';

/** One figure of the summary, already formatted and translated. */
export interface TimeseriesSummaryItem {
  /** Stable key, used to track the item. */
  readonly key: string;
  readonly label: string;
  readonly value: string;
  /** Line under the value: the comparison, the split or how it is computed. */
  readonly hint: string;
}

/**
 * Totals of the range above the chart: the answer to "how much did we spend" without adding up the
 * periods by hand. A labelled list, so a screen reader announces how many figures there are and
 * reads each one as label, value and hint. Each figure is a `GenericStat` as the kit draws it; the
 * cards line up in even rows and share the height of their row.
 */
@Component({
  selector: 'app-timeseries-summary',
  standalone: true,
  imports: [GenericStat],
  template: `
    <!-- role="list": Safari/VoiceOver drops the list semantics of a list without bullets. -->
    <ul class="summary" role="list" [attr.aria-label]="label()">
      @for (item of items(); track item.key) {
        <li class="item">
          <generic-stat [label]="item.label" [value]="item.value" [hint]="item.hint" />
        </li>
      }
    </ul>
  `,
  styles: `
    /* Four figures: one row of four, two rows of two or one column, never three and a lone card.
       The columns follow the width the summary gets, not the window (the shell keeps a sidebar). */
    :host {
      display: block;
      container-type: inline-size;
    }

    .summary {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    @container (max-width: 44rem) {
      .summary {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @container (max-width: 22rem) {
      .summary {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    /* Every card as tall as the tallest of its row, whatever the length of its hint: the host of
       GenericStat is a block, so making it a grid lets the kit's card stretch to the row. */
    .item {
      display: grid;
      min-width: 0;
    }

    .item > generic-stat {
      display: grid;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimeseriesSummaryComponent {
  /** Figures in reading order; the first one is the total cost. */
  readonly items = input.required<TimeseriesSummaryItem[]>();

  /** Accessible name of the summary, e.g. "Totales del rango". */
  readonly label = input('');
}
