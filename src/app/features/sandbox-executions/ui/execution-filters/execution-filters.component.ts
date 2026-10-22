import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericInput, GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { SANDBOX_EXECUTION_STATUSES } from '../../../../core/models/sandbox-execution.model';
import { ListFilterBarComponent } from '../../../../shared/ui/list-filter-bar/list-filter-bar.component';
import {
  SearchableSelectComponent,
  SearchableSelectOption,
} from '../../../../shared/ui/searchable-select/searchable-select.component';

/**
 * Filters of the executions screen: the challenge (mandatory in the listing), the status and a range
 * of days. It keeps no state: the page owns the values, this only lays the controls out and reports
 * what the person picks. Clearing the filters leaves the challenge alone, because without it there
 * is nothing to list.
 */
@Component({
  selector: 'app-execution-filters',
  imports: [GenericInput, GenericSelect, ListFilterBarComponent, SearchableSelectComponent, TPipe],
  templateUrl: './execution-filters.component.html',
  styleUrl: './execution-filters.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExecutionFiltersComponent {
  private readonly i18n = inject(I18nPort);

  readonly challengeOptions = input.required<SearchableSelectOption[]>();
  readonly challengeId = input('');
  readonly challengesLoading = input(false);
  /** Status picked; an empty text means all of them. */
  readonly status = input('');
  /** First day of the range, `yyyy-MM-dd`; empty for no lower bound. */
  readonly from = input('');
  /** Last day of the range, `yyyy-MM-dd`; empty for no upper bound. */
  readonly to = input('');
  /** Results the server found, to say it out loud; `null` while unknown. */
  readonly total = input<number | null>(null);

  readonly challengeChange = output<string>();
  readonly statusChange = output<string>();
  readonly fromChange = output<string>();
  readonly toChange = output<string>();
  readonly cleared = output<void>();

  protected readonly statusOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('common.filters.all') },
      ...SANDBOX_EXECUTION_STATUSES.map(status => ({
        value: status,
        label: this.i18n.t(`sandboxExecutions.status.${status}`),
      })),
    ];
  });

  protected readonly activeCount = computed(
    () => [this.status(), this.from(), this.to()].filter(value => value !== '').length,
  );

  /** A range that ends before it starts has no results; say it instead of showing an empty table. */
  protected readonly rangeError = computed(() => {
    this.i18n.lang();
    return this.from() !== '' && this.to() !== '' && this.from() > this.to()
      ? this.i18n.t('sandboxExecutions.filters.rangeInvalid')
      : '';
  });
}
