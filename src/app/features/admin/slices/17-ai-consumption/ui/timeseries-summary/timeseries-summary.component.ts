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
 * reads each one as label, value and hint.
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
    .summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(9.5rem, 100%), 1fr));
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .item {
      min-width: 0;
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
