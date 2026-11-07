import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericButton,
  GenericFilterChips,
  GenericInput,
  GenericSegmented,
  type GenericFilterChipOption,
  type GenericSegmentedOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  MOVEMENT_FILTER_NAMES,
  type EconomyPeriod,
  type MovementFilter,
} from '../../data-access/staff-economy';
import {
  MOVEMENT_DIRECTIONS,
  parseAmountBound,
  type MovementDirection,
} from '../../data-access/staff-filters';

/**
 * Periods offered as chips, in reading order. The whole course is where "Limpiar filtros" goes
 * back to, and a custom window is what typing a date makes: neither is a chip.
 */
const PERIOD_CHIPS: readonly EconomyPeriod[] = ['today', 'days7', 'days30', 'week', 'month'];

/**
 * Filters of the staff movements, in groups: the period (chips and dates, one window), the type of
 * movement, credits or debits, and the coins amount. Every change is told at once: the page
 * applies it live, so there is no "Apply". Presentational: it holds no state of its own.
 */
@Component({
  selector: 'app-staff-filters-panel',
  imports: [GenericButton, GenericFilterChips, GenericInput, GenericSegmented, TPipe],
  templateUrl: './staff-filters-panel.component.html',
  styleUrl: './staff-filters-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StaffFiltersPanelComponent {
  private readonly i18n = inject(I18nPort);

  readonly period = input.required<EconomyPeriod>();
  readonly fromDay = input.required<string>();
  readonly toDay = input.required<string>();
  readonly filter = input.required<MovementFilter>();
  readonly direction = input.required<MovementDirection>();
  /** The amount bounds as typed, so a half-typed number stays in its field. */
  readonly minAmount = input.required<string>();
  readonly maxAmount = input.required<string>();
  /** Error of the dates, already worded by the page; empty when they are fine. */
  readonly rangeError = input('');
  /** What is wrong with the amount bounds, if anything. */
  readonly amountProblem = input<null | 'invalid' | 'order'>(null);

  readonly periodPick = output<string>();
  readonly dayPick = output<{ bound: 'from' | 'to'; day: string }>();
  readonly filterPick = output<string>();
  readonly directionPick = output<MovementDirection>();
  readonly amountChange = output<{ bound: 'min' | 'max'; text: string }>();
  readonly clear = output<void>();

  protected readonly periodOptions = computed<GenericFilterChipOption[]>(() => {
    this.i18n.lang();
    return PERIOD_CHIPS.map(value => ({
      value,
      label: this.i18n.t(`accounting.staffEconomy.period.${value}`),
    }));
  });

  /** No chip is on for the whole course or a custom window. */
  protected readonly periodValue = computed(() =>
    PERIOD_CHIPS.includes(this.period()) ? [this.period()] : [],
  );

  protected readonly filterOptions = computed<GenericFilterChipOption[]>(() => {
    this.i18n.lang();
    return MOVEMENT_FILTER_NAMES.map(value => ({
      value,
      label: this.i18n.t(`accounting.staffEconomy.filter.${value}`),
    }));
  });

  protected readonly directionOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return MOVEMENT_DIRECTIONS.map(value => ({
      value,
      label: this.i18n.t(`accounting.staffEconomy.filters.direction.${value}`),
    }));
  });

  /** The error goes on the field that has it: the bound that is not a number, or "to" when out of order. */
  protected readonly minAmountError = computed(() =>
    this.amountProblem() === 'invalid' && parseAmountBound(this.minAmount()) === undefined
      ? this.i18n.t('accounting.staffEconomy.filters.amountInvalid')
      : '',
  );

  protected readonly maxAmountError = computed(() => {
    const problem = this.amountProblem();
    if (problem === 'order') return this.i18n.t('accounting.staffEconomy.filters.amountOrder');
    return problem === 'invalid' && parseAmountBound(this.maxAmount()) === undefined
      ? this.i18n.t('accounting.staffEconomy.filters.amountInvalid')
      : '';
  });

  // A single selection always has one value; an empty one changes nothing.
  protected pickPeriod(values: string[]): void {
    if (values[0]) this.periodPick.emit(values[0]);
  }

  protected pickFilter(values: string[]): void {
    if (values[0]) this.filterPick.emit(values[0]);
  }

  protected pickDirection(value: string): void {
    const direction = MOVEMENT_DIRECTIONS.find(candidate => candidate === value);
    if (direction) this.directionPick.emit(direction);
  }
}
