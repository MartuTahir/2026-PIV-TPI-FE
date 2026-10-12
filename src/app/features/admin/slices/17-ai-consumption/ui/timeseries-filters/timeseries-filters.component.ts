import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  GenericCheckbox,
  GenericInput,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';

/**
 * Filters of the evolution screen: granularity, domain, date range and the courses without AI.
 * Presentational: the page owns the values and validates the range; this only shows them and
 * reports each change.
 */
@Component({
  selector: 'app-timeseries-filters',
  standalone: true,
  imports: [GenericCheckbox, GenericInput, GenericSegmented, GenericSelect, TPipe],
  template: `
    <div
      class="filters"
      role="group"
      [attr.aria-label]="'adminAiConsumption.timeseries.filters.label' | t"
    >
      <!-- GenericSegmented only names its group for screen readers; the visible label, styled like
           the other fields (kit .tpi-field), keeps the four filters aligned on one row. -->
      <div class="tpi-field granularity">
        <span aria-hidden="true">
          {{ 'adminAiConsumption.timeseries.filters.granularity' | t }}
        </span>
        <generic-segmented
          [label]="'adminAiConsumption.timeseries.filters.granularity' | t"
          [options]="granularityOptions()"
          [value]="granularity()"
          (valueChange)="granularityChange.emit($event)"
        />
      </div>
      <generic-select
        class="domain"
        [label]="'adminAiConsumption.timeseries.filters.domain' | t"
        [options]="domainOptions()"
        [value]="domain()"
        (valueChange)="domainChange.emit($event)"
      />
      <generic-input
        class="date"
        type="date"
        [label]="'adminAiConsumption.timeseries.filters.from' | t"
        [value]="from()"
        [error]="rangeError()"
        (valueChange)="fromChange.emit($event)"
      />
      <generic-input
        class="date"
        type="date"
        [label]="'adminAiConsumption.timeseries.filters.to' | t"
        [hint]="'adminAiConsumption.timeseries.filters.rangeHint' | t"
        [value]="to()"
        (valueChange)="toChange.emit($event)"
      />
      <generic-checkbox
        class="non-ai"
        [label]="'adminAiConsumption.timeseries.filters.includeNonAi' | t"
        [description]="'adminAiConsumption.timeseries.filters.includeNonAiHint' | t"
        [checked]="includeNonAi()"
        (checkedChange)="includeNonAiChange.emit($event)"
      />
    </div>
  `,
  styles: `
    /* Granularity, domain, from and to share one row; the checkbox goes below. */
    .filters {
      display: grid;
      grid-template-columns: auto repeat(3, minmax(10rem, 1fr));
      gap: 1rem;
      align-items: start;
    }

    .non-ai {
      grid-column: 1 / -1;
    }

    @media (max-width: 56rem) {
      .filters {
        grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimeseriesFiltersComponent {
  /** Options of the granularity switch, already translated. */
  readonly granularityOptions = input.required<GenericSegmentedOption[]>();

  /** Options of the domain select, already translated; the empty value means every domain. */
  readonly domainOptions = input.required<GenericSelectOption[]>();

  readonly granularity = input.required<string>();

  /** Selected domain, or `''` for every domain. */
  readonly domain = input.required<string>();

  readonly from = input.required<string>();
  readonly to = input.required<string>();
  readonly includeNonAi = input.required<boolean>();

  /** Problem of the range, already translated; empty when the range is valid. */
  readonly rangeError = input('');

  readonly granularityChange = output<string>();
  readonly domainChange = output<string>();
  readonly fromChange = output<string>();
  readonly toChange = output<string>();
  readonly includeNonAiChange = output<boolean>();
}
