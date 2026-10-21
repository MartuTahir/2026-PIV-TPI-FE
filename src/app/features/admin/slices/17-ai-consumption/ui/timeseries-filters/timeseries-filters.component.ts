import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericCheckbox, GenericInput, GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';

/**
 * Filters of the evolution screen: granularity, domain, date range and the courses without AI.
 * Presentational: the page owns the values and validates the range; this only shows them and
 * reports each change.
 */
@Component({
  selector: 'app-timeseries-filters',
  standalone: true,
  imports: [GenericCheckbox, GenericInput, GenericSelect, TPipe],
  template: `
    <div
      class="filters"
      role="group"
      [attr.aria-label]="'admin.aiConsumption.timeseries.filters.label' | t"
    >
      <!-- A select like the domain one, not GenericSegmented: the segmented buttons are shorter
           than the form controls, so the four filters would not share one height. -->
      <generic-select
        class="granularity"
        [label]="'admin.aiConsumption.timeseries.filters.granularity' | t"
        [options]="granularityOptions()"
        [value]="granularity()"
        (valueChange)="granularityChange.emit($event)"
      />
      <generic-select
        class="domain"
        [label]="'admin.aiConsumption.timeseries.filters.domain' | t"
        [options]="domainOptions()"
        [value]="domain()"
        (valueChange)="domainChange.emit($event)"
      />
      <generic-input
        class="date"
        type="date"
        [label]="'admin.aiConsumption.timeseries.filters.from' | t"
        [hint]="'admin.aiConsumption.timeseries.filters.fromHint' | t"
        [max]="to() || undefined"
        [value]="from()"
        [error]="fromError()"
        (valueChange)="fromChange.emit($event)"
      />
      <generic-input
        class="date"
        type="date"
        [label]="'admin.aiConsumption.timeseries.filters.to' | t"
        [hint]="'admin.aiConsumption.timeseries.filters.rangeHint' | t"
        [min]="from() || undefined"
        [value]="to()"
        [error]="toError()"
        (valueChange)="toChange.emit($event)"
      />
      <generic-checkbox
        class="non-ai"
        [label]="'admin.aiConsumption.timeseries.filters.includeNonAi' | t"
        [description]="'admin.aiConsumption.timeseries.filters.includeNonAiHint' | t"
        [checked]="includeNonAi()"
        (checkedChange)="includeNonAiChange.emit($event)"
      />
    </div>
  `,
  styles: `
    /* Granularity, domain, from and to share one row; the checkbox goes below. */
    .filters {
      display: grid;
      grid-template-columns: repeat(4, minmax(10rem, 1fr));
      gap: 1rem;
      align-items: start;
    }

    /* Its own row, but only as wide as its text: a row-wide label made the whole line clickable. */
    .non-ai {
      grid-column: 1 / -1;
      justify-self: start;
    }

    @media (max-width: 56rem) {
      .filters {
        grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr));
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimeseriesFiltersComponent {
  /** Options of the granularity select, already translated. */
  readonly granularityOptions = input.required<GenericSelectOption[]>();

  /** Options of the domain select, already translated; the empty value means every domain. */
  readonly domainOptions = input.required<GenericSelectOption[]>();

  readonly granularity = input.required<string>();

  /** Selected domain, or `''` for every domain. */
  readonly domain = input.required<string>();

  readonly from = input.required<string>();
  readonly to = input.required<string>();
  readonly includeNonAi = input.required<boolean>();

  /** Range problem shown on "Desde", already translated; empty when it is not about that date. */
  readonly fromError = input('');

  /** Range problem shown on "Hasta", already translated; empty when it is not about that date. */
  readonly toError = input('');

  readonly granularityChange = output<string>();
  readonly domainChange = output<string>();
  readonly fromChange = output<string>();
  readonly toChange = output<string>();
  readonly includeNonAiChange = output<boolean>();
}
