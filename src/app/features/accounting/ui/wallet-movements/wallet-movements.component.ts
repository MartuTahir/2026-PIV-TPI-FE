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
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericInput,
  GenericItemIcon,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSkeleton,
} from '@2026-p4-fe/ui';
import type { GenericSelectOption } from '@2026-p4-fe/ui';

import {
  CUSTOM_PERIOD,
  MOVEMENT_PERIODS,
  filterMovements,
  groupMovementsByDay,
  isMovementPeriod,
  isMovementResourceFilter,
  summarizeMovements,
} from '../../data-access/accounting-movements';
import type {
  CustomRangeProblem,
  MovementDayGroup,
  MovementPeriod,
  MovementResource,
  MovementResourceFilter,
  WalletMovement,
} from '../../data-access/accounting-movements';
import type { ItemArt } from '../../data-access/item-art';
import type { MovementItem } from '../../data-access/movement-item';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ACCOUNTING_HELP_TOPICS } from '../../help-topics';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/** Resources the list can be narrowed to; labels are `accounting.movements.resources.*`. */
const RESOURCES = ['all', 'coins', 'lives', 'xp', 'items'] as const;

/** Movements shown per page of the list until the student picks another size. */
export const MOVEMENTS_PER_PAGE = 20;

/** Page sizes the student can pick. */
const PAGE_SIZES = [10, 20, 50];

/** A day of the list with the net change of each resource in it. */
interface DayView extends MovementDayGroup {
  net: string;
}

/**
 * Wallet movements of one course: filters (name, resource, period or a from/to range), the totals
 * of the whole period and the filtered movements grouped by day, one numbered page at a time. Each
 * movement opens a detail with its full date and time, its amount, whether it was reverted and,
 * for a purchase, the item bought (its title already names its kind and origin); no id is ever shown. The resource, period and range
 * are models so the page can drive them (shortcuts of the stats strip, fetch window).
 */
@Component({
  selector: 'app-wallet-movements',
  imports: [
    AnnouncePaginationDirective,
    TPipe,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericInput,
    GenericItemIcon,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    HelpHintComponent,
  ],
  templateUrl: './wallet-movements.component.html',
  styleUrl: './wallet-movements.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WalletMovementsComponent {
  /** Movements of the selected period, newest first. */
  readonly movements = input.required<readonly WalletMovement[]>();
  readonly loading = input(false);
  readonly error = input(false);
  /** True when the items could not be read: the coins and lives stay, with a notice. */
  readonly itemsError = input(false);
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

  /** Item the open purchase bought; null while it loads or when it could not be read. */
  readonly openItem = input<MovementItem | null>(null);
  readonly openItemLoading = input(false);
  /** The order of the open purchase could not be read, so its row says so. */
  readonly openItemFailed = input(false);

  /** Emitted when "Reintentar" of the error state is pressed. */
  readonly retry = output<void>();
  /** Emitted when "Reintentar" of the items notice is pressed. */
  readonly itemsRetry = output<void>();
  /** Emitted with the movement whose detail the student opens, or null when they close it. */
  readonly opened = output<WalletMovement | null>();

  /** Definition of the movements, in the help button beside the title. */
  protected readonly help = ACCOUNTING_HELP_TOPICS;

  private readonly i18n = inject(I18nPort);

  protected readonly query = signal('');
  protected readonly pageSize = signal(MOVEMENTS_PER_PAGE);
  protected readonly pageSizes = PAGE_SIZES;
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
  /** True while the resource or the name narrows the list, so it can offer to clear them. */
  protected readonly isFiltered = computed(
    () => this.resource() !== 'all' || this.query().trim() !== '',
  );
  /** Only items were asked for and they failed: the notice says so, not "no movements". */
  protected readonly itemsUnavailable = computed(
    () => this.itemsError() && this.resource() === 'items',
  );
  private readonly number = computed(() => new Intl.NumberFormat(this.i18n.locale()));
  // A 24-hour clock in every language: no AM/PM anywhere in the app.
  private readonly clock = computed(
    () =>
      new Intl.DateTimeFormat(this.i18n.locale(), {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
  );
  private readonly fullDate = computed(
    () =>
      new Intl.DateTimeFormat(this.i18n.locale(), {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
  );

  protected readonly filtered = computed(() =>
    filterMovements(this.movements(), this.resource(), this.query()),
  );
  protected readonly countLabel = computed(() => {
    const count = this.filtered().length;
    this.i18n.lang();
    return count === 1
      ? this.i18n.t('accounting.movements.countOne')
      : this.i18n.t('accounting.movements.countOther', { count: this.format(count) });
  });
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
  /** Movement whose detail is open; closed when the list changes. */
  protected readonly openId = linkedSignal<string, string | null>({
    source: this.listKey,
    computation: () => null,
  });
  private readonly pageMovements = computed(() => {
    const start = this.page() * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });
  /** The whole period, whatever the filters: the label says "En este período". */
  protected readonly totals = computed(() => summarizeMovements(this.movements()));
  protected readonly spentCoins = computed(() => Math.abs(this.totals().coinsSpent));
  protected readonly livesUnit = computed(() =>
    this.text(
      `accounting.movements.units.${Math.abs(this.totals().livesNet) === 1 ? 'lifeOne' : 'lifeOther'}`,
    ),
  );
  protected readonly groups = computed<DayView[]>(() =>
    groupMovementsByDay(this.pageMovements(), {
      locale: this.i18n.locale(),
      today: this.text('accounting.movements.today'),
      yesterday: this.text('accounting.movements.yesterday'),
    }).map(group => ({ ...group, net: this.dayNet(group.movements) })),
  );

  protected onResourceChange(value: string): void {
    if (isMovementResourceFilter(value)) {
      this.resource.set(value);
    }
  }

  protected onPeriodChange(value: string): void {
    if (isMovementPeriod(value)) {
      this.period.set(value);
    }
  }

  protected clearFilters(): void {
    this.resource.set('all');
    this.query.set('');
  }

  protected toggle(movement: WalletMovement): void {
    const open = this.openId() === movement.id ? null : movement;
    this.openId.set(open?.id ?? null);
    this.opened.emit(open);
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

  protected when(movement: WalletMovement): string {
    const text = this.fullDate().format(movement.occurredAt);
    // ui-review: capitalizes the formatted date (weekday first), these are not initials.
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  protected unit(movement: WalletMovement): string {
    if (movement.item) {
      const count = Math.abs(movement.amount) === 1 ? 'One' : 'Other';
      return this.text(`accounting.itemLedger.units.${movement.item.unit}${count}`);
    }
    return this.unitOf(movement.resource, movement.amount);
  }

  /** Sprite of a movement: its item, or the one of its resource. */
  protected art(movement: WalletMovement): ItemArt {
    if (movement.item) return movement.item.art;
    return { kind: movement.resource === 'lives' ? 'heart' : 'coin', tier: 1 };
  }

  private unitOf(resource: MovementResource, amount: number): string {
    const one = Math.abs(amount) === 1;
    if (resource === 'lives') {
      return this.text(`accounting.movements.units.${one ? 'lifeOne' : 'lifeOther'}`);
    }
    // XP is XP, one or many.
    if (resource === 'xp') {
      return this.text('accounting.movements.units.xp');
    }
    return this.text(`accounting.movements.units.${one ? 'coinOne' : 'coinOther'}`);
  }

  /**
   * Net change of each resource in a day, e.g. `+40 monedas · −1 vida · +50 XP`. Items stay out:
   * units and uses do not add up.
   */
  private dayNet(movements: readonly WalletMovement[]): string {
    const resources: MovementResource[] = ['coins', 'lives', 'xp'];
    return resources
      .map(resource => ({
        resource,
        total: movements
          .filter(movement => movement.resource === resource)
          .reduce((sum, movement) => sum + movement.amount, 0),
      }))
      .filter(({ total }) => total !== 0)
      .map(({ resource, total }) => `${this.signed(total)} ${this.unitOf(resource, total)}`)
      .join(' · ');
  }

  /** Translation that follows the active language. */
  private text(key: string): string {
    this.i18n.lang();
    return this.i18n.t(key);
  }
}
