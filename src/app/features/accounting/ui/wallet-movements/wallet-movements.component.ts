import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericEmptyState,
  GenericIcon,
  GenericInput,
  GenericPagination,
  GenericSelect,
  GenericSpinner,
} from '@2026-p4-fe/ui';
import type { GenericSelectOption } from '@2026-p4-fe/ui';

import {
  CUSTOM_PERIOD,
  MOVEMENT_PERIODS,
  filterMovements,
  groupMovementsByDay,
  isMovementPeriod,
  summarizeMovements,
} from '../../data-access/accounting-movements';
import type {
  CustomRangeProblem,
  MovementPeriod,
  MovementResourceFilter,
  WalletMovement,
} from '../../data-access/accounting-movements';
import { I18nPort, TPipe } from '../../../../core/i18n';

/** Resources the list can be narrowed to; labels are `accounting.movements.resources.*`. */
const RESOURCES = ['all', 'coins', 'lives'] as const;

/** Movements shown per page of the list. */
export const MOVEMENTS_PER_PAGE = 20;

/**
 * Wallet movements of one course: filters (resource, name, period or a from/to range), the totals
 * of the whole period and the filtered movements grouped by day, one numbered page at a time. The
 * resource, period and range are models so the page can drive them (shortcuts of the stats strip,
 * fetch window).
 */
@Component({
  selector: 'app-wallet-movements',
  imports: [
    TPipe,
    GenericButton,
    GenericEmptyState,
    GenericIcon,
    GenericInput,
    GenericPagination,
    GenericSelect,
    GenericSpinner,
  ],
  template: `
    <section class="panel" aria-labelledby="wallet-movements-title">
      <h2 id="wallet-movements-title" class="title">
        {{ 'accounting.movements.title' | t }}
      </h2>

      <div class="filters">
        <generic-select
          [label]="'accounting.movements.resource' | t"
          [options]="resourceOptions()"
          [value]="resource()"
          (valueChange)="onResourceChange($event)"
        />
        <generic-input
          [label]="'accounting.movements.searchLabel' | t"
          [placeholder]="'accounting.movements.searchPlaceholder' | t"
          [value]="query()"
          (valueChange)="query.set($event)"
        />
        <generic-select
          [label]="'accounting.movements.period' | t"
          [options]="periodOptions()"
          [value]="period()"
          (valueChange)="onPeriodChange($event)"
        />
        @if (isCustom()) {
          <generic-input
            type="date"
            [label]="'accounting.movements.rangeFrom' | t"
            [value]="rangeFrom()"
            (valueChange)="rangeFrom.set($event)"
          />
          <generic-input
            type="date"
            [label]="'accounting.movements.rangeTo' | t"
            [value]="rangeTo()"
            (valueChange)="rangeTo.set($event)"
          />
        }
      </div>

      @if (rangeProblem(); as problem) {
        <p class="notice" role="note">
          {{ 'accounting.movements.range.' + problem | t }}
        </p>
      } @else if (!loading() && !error()) {
        <p class="summary" aria-live="polite">
          {{ 'accounting.movements.inPeriod' | t }}
          <b class="up">+{{ format(totals().coinsGained) }}</b>
          /
          <b class="down">−{{ format(spentCoins()) }}</b>
          {{ 'accounting.movements.coinsUnit' | t }} ·
          <b [class]="totals().livesNet < 0 ? 'down' : 'up'">{{ signed(totals().livesNet) }}</b>
          {{ livesUnit() }}
        </p>
        @if (truncatedAt(); as limit) {
          <p class="notice" role="note">
            {{ 'accounting.movements.truncated' | t: { count: limit } }}
          </p>
        }
      }

      <div class="body" aria-live="polite">
        @if (rangeProblem()) {
          <!-- Nothing was asked for: the notice above says what is missing. -->
        } @else if (loading()) {
          <div class="state" aria-busy="true">
            <generic-spinner [label]="'accounting.movements.loading' | t" />
          </div>
        } @else if (error()) {
          <generic-empty-state
            [title]="'accounting.movements.loadErrorTitle' | t"
            [description]="'accounting.movements.loadErrorDescription' | t"
          >
            <generic-button action variant="ghost" size="sm" (click)="retry.emit()">
              {{ 'accounting.errors.retry' | t }}
            </generic-button>
          </generic-empty-state>
        } @else if (groups().length === 0) {
          <generic-empty-state
            [title]="'accounting.movements.emptyTitle' | t"
            [description]="'accounting.movements.emptyDescription' | t"
          />
        } @else {
          @for (group of groups(); track group.key) {
            <h3 class="day">{{ group.label }}</h3>
            <ul class="list">
              @for (movement of group.movements; track movement.id) {
                <li class="row">
                  <span class="icon" aria-hidden="true">
                    <generic-icon
                      [name]="movement.resource === 'lives' ? 'heart' : 'coin'"
                      [size]="20"
                    />
                  </span>
                  <div class="main">
                    <p class="name">{{ movement.title }}</p>
                    <p class="meta">{{ time(movement) }} · {{ movement.kindLabel }}</p>
                  </div>
                  <p
                    class="amount"
                    [class.down]="movement.amount < 0"
                    [class.up]="movement.amount > 0"
                  >
                    {{ signed(movement.amount) }}
                    {{ unit(movement) }}
                  </p>
                </li>
              }
            </ul>
          }
          @if (filtered().length > perPage) {
            <!--
              The kit has no switch to hide its parts: a blank summaryText replaces the
              "from-to of total" line and no pageSizeOptions drops the page size select.
            -->
            <generic-pagination
              class="pager"
              summaryText=" "
              [noun]="'accounting.movements.pagination.noun' | t"
              [navLabel]="'accounting.movements.pagination.nav' | t"
              [previousLabel]="'accounting.movements.pagination.previous' | t"
              [nextLabel]="'accounting.movements.pagination.next' | t"
              [pageLabel]="'accounting.movements.pagination.page' | t"
              [page]="page()"
              [pageSize]="perPage"
              [pageSizeOptions]="[]"
              [total]="filtered().length"
              (pageChange)="page.set($event)"
            />
          }
        }
      </div>
    </section>
  `,
  styleUrl: './wallet-movements.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WalletMovementsComponent {
  /** Movements of the selected period, newest first. */
  readonly movements = input.required<readonly WalletMovement[]>();
  readonly loading = input(false);
  readonly error = input(false);
  /** Movements the page asked per ledger when it left some out, so the list says it is partial. */
  readonly truncatedAt = input<number | null>(null);

  readonly resource = model<MovementResourceFilter>('all');
  /** Why the custom range is not asked for yet, worked out by the page that asks for it. */
  readonly rangeProblem = input<CustomRangeProblem | undefined>(undefined);

  /** Months back, one of `MOVEMENT_PERIODS`, or `custom` for the from/to range. */
  readonly period = model<MovementPeriod>('3');
  /** First day of the custom range (`yyyy-mm-dd`), included. */
  readonly rangeFrom = model('');
  /** Last day of the custom range (`yyyy-mm-dd`), included. */
  readonly rangeTo = model('');

  /** Emitted when "Reintentar" of the error state is pressed. */
  readonly retry = output<void>();

  private readonly i18n = inject(I18nPort);

  protected readonly query = signal('');
  protected readonly resourceOptions = computed<GenericSelectOption[]>(() =>
    RESOURCES.map(value => ({
      value,
      label: this.text(`accounting.movements.resources.${value}`),
    })),
  );
  protected readonly periodOptions = computed<GenericSelectOption[]>(() => [
    ...MOVEMENT_PERIODS.map(({ value, labelKey }) => ({ value, label: this.text(labelKey) })),
    { value: CUSTOM_PERIOD, label: this.text('accounting.movements.periods.custom') },
  ]);
  protected readonly isCustom = computed(() => this.period() === CUSTOM_PERIOD);
  protected readonly perPage = MOVEMENTS_PER_PAGE;
  private readonly number = computed(() => new Intl.NumberFormat(this.i18n.locale()));
  private readonly clock = computed(
    () => new Intl.DateTimeFormat(this.i18n.locale(), { hour: '2-digit', minute: '2-digit' }),
  );

  protected readonly filtered = computed(() =>
    filterMovements(this.movements(), this.resource(), this.query()),
  );
  /**
   * What the list shows: the filters and the ids of the filtered movements. A string, so a new
   * array with the same movements (a reload that brings the same ones) does not count as a change.
   */
  private readonly listKey = computed(() =>
    [this.resource(), this.query(), ...this.filtered().map(movement => movement.id)].join('\n'),
  );
  /** Zero-based page of the list; back to the first one when a filter or the movements change. */
  protected readonly page = linkedSignal<string, number>({
    source: this.listKey,
    computation: () => 0,
  });
  private readonly pageMovements = computed(() => {
    const start = this.page() * MOVEMENTS_PER_PAGE;
    return this.filtered().slice(start, start + MOVEMENTS_PER_PAGE);
  });
  /** The whole period, whatever the filters: the label says "En este período". */
  protected readonly totals = computed(() => summarizeMovements(this.movements()));
  protected readonly spentCoins = computed(() => Math.abs(this.totals().coinsSpent));
  protected readonly livesUnit = computed(() =>
    this.text(
      `accounting.movements.units.${Math.abs(this.totals().livesNet) === 1 ? 'lifeOne' : 'lifeOther'}`,
    ),
  );
  protected readonly groups = computed(() =>
    groupMovementsByDay(this.pageMovements(), {
      locale: this.i18n.locale(),
      today: this.text('accounting.movements.today'),
      yesterday: this.text('accounting.movements.yesterday'),
    }),
  );

  protected onResourceChange(value: string): void {
    if (value === 'all' || value === 'coins' || value === 'lives') {
      this.resource.set(value);
    }
  }

  protected onPeriodChange(value: string): void {
    if (isMovementPeriod(value)) {
      this.period.set(value);
    }
  }

  protected format(value: number): string {
    return this.number().format(value);
  }

  protected signed(value: number): string {
    if (value === 0) {
      return '0';
    }
    return `${value > 0 ? '+' : '−'}${this.number().format(Math.abs(value))}`;
  }

  protected time(movement: WalletMovement): string {
    return this.clock().format(movement.occurredAt);
  }

  protected unit(movement: WalletMovement): string {
    const one = Math.abs(movement.amount) === 1;
    if (movement.resource === 'lives') {
      return this.text(`accounting.movements.units.${one ? 'lifeOne' : 'lifeOther'}`);
    }
    return this.text(`accounting.movements.units.${one ? 'coinOne' : 'coinOther'}`);
  }

  /** Translation that follows the active language. */
  private text(key: string): string {
    this.i18n.lang();
    return this.i18n.t(key);
  }
}
