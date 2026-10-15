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
      [attr.aria-label]="'admin.aiConsumption.timeseries.filters.label' | t"
    >
      <!-- GenericSegmented only names its group for screen readers; the visible label, styled like
           the other fields (kit .tpi-field), keeps the four filters aligned on one row. -->
      <div class="tpi-field granularity">
        <span aria-hidden="true">
          {{ 'admin.aiConsumption.timeseries.filters.granularity' | t }}
        </span>
        <generic-segmented
          [label]="'admin.aiConsumption.timeseries.filters.granularity' | t"
          [options]="granularityOptions()"
          [value]="granularity()"
          (valueChange)="granularityChange.emit($event)"
        />
      </div>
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
        [value]="from()"
        [error]="fromError()"
        (valueChange)="fromChange.emit($event)"
      />
      <generic-input
        class="date"
        type="date"
        [label]="'admin.aiConsumption.timeseries.filters.to' | t"
        [hint]="'admin.aiConsumption.timeseries.filters.rangeHint' | t"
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
      grid-template-columns: auto repeat(3, minmax(10rem, 1fr));
      gap: 1rem;
      align-items: start;
    }

    .non-ai {
      grid-column: 1 / -1;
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
