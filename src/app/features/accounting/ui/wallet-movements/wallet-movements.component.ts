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
  GenericSegmented,
  GenericSelect,
  GenericSkeleton,
  GenericStat,
} from '@2026-p4-fe/ui';
import type { GenericSegmentedOption, GenericSelectOption } from '@2026-p4-fe/ui';

import {
  CUSTOM_PERIOD,
  MOVEMENT_DIRECTIONS,
  MOVEMENT_PERIODS,
  coinsBalanceOf,
  filterMovements,
  groupMovementsByDay,
  isMovementPeriod,
  isMovementResourceFilter,
  isUnchanged,
  movementParts,
  summarizeMovements,
} from '../../data-access/accounting-movements';
import type { ItemLedgerEntry } from '../../data-access/item-ledger';
import type {
  CustomRangeProblem,
  MovementDayGroup,
  MovementDirection,
  MovementPeriod,
  MovementResource,
  MovementResourceFilter,
  WalletMovement,
} from '../../data-access/accounting-movements';
import type { ItemArt } from '../../data-access/item-art';
import type { MovementItem } from '../../data-access/movement-item';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../core/pagination';
import { RegionalFormatService } from '../../../../core/format';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ACCOUNTING_HELP_TOPICS } from '../../help-topics';
import { ResourceAmountComponent } from '../resource-amount/resource-amount.component';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/** Resources the list can be narrowed to; labels are `accounting.movements.resources.*`. */
const RESOURCES = ['all', 'coins', 'lives', 'xp', 'items'] as const;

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
    GenericSegmented,
    GenericSelect,
    GenericSkeleton,
    GenericStat,
    HelpHintComponent,
    ResourceAmountComponent,
  ],
  templateUrl: './wallet-movements.component.html',
  styleUrl: './wallet-movements.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WalletMovementsComponent {
  /** Movements of the selected period, newest first. */
  readonly movements = input.required<readonly WalletMovement[]>();
  /** Which list this is (its course and scope): another one starts on its first page. */
  readonly listId = input('');
  readonly loading = input(false);
  readonly error = input(false);
  /** True when the items could not be read: the coins and lives stay, with a notice. */
  readonly itemsError = input(false);
  /** Movements the page asked per ledger when it left some out, so the list says it is partial. */
  readonly truncatedAt = input<number | null>(null);
  /** Coins the course holds today (auction bids, purchases in progress); null hides the figure. */
  readonly reservedCoins = input<number | null>(null);

  readonly resource = model<MovementResourceFilter>('all');
  /** Coins credits, coins debits or every movement (see `filterMovements`). */
  readonly direction = model<MovementDirection>('all');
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
  private readonly formatService = inject(RegionalFormatService);

  protected readonly query = signal('');
  protected readonly pageSize = persistedPageSize(PAGE_SIZE.dense);
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.dense;
  protected readonly resourceOptions = computed<GenericSelectOption[]>(() =>
    RESOURCES.map(value => ({
      value,
      label: this.text(`accounting.movements.resources.${value}`),
    })),
  );
  protected readonly directionOptions = computed<GenericSegmentedOption[]>(() =>
    MOVEMENT_DIRECTIONS.map(value => ({
      value,
      label: this.text(`accounting.movements.direction.${value}`),
    })),
  );
  protected readonly periodOptions = computed<GenericSelectOption[]>(() => [
    ...MOVEMENT_PERIODS.map(({ value, labelKey }) => ({ value, label: this.text(labelKey) })),
    { value: CUSTOM_PERIOD, label: this.text('accounting.movements.periods.custom') },
  ]);
  protected readonly isCustom = computed(() => this.period() === CUSTOM_PERIOD);
  /** True while the resource, the direction or the name narrows the list, so it can offer to clear them. */
  protected readonly isFiltered = computed(
    () => this.resource() !== 'all' || this.direction() !== 'all' || this.query().trim() !== '',
  );
  /** Only items were asked for and they failed: the notice says so, not "no movements". */
  protected readonly itemsUnavailable = computed(
    () => this.itemsError() && this.resource() === 'items',
  );

  protected readonly filtered = computed(() =>
    filterMovements(this.movements(), this.resource(), this.query(), this.direction()),
  );
  protected readonly countLabel = computed(() => {
    const count = this.filtered().length;
    this.i18n.lang();
    return count === 1
      ? this.i18n.t('accounting.movements.countOne')
      : this.i18n.t('accounting.movements.countOther', { count: this.format(count) });
  });
  /**
   * The list and the filters the student set on it. Only a change here takes the student back to
   * the first page and closes the open detail: movements that land later (the XP of Roadmap, a
   * reload) leave them where they were.
   */
  private readonly filterKey = computed(() =>
    [
      this.listId(),
      this.resource(),
      this.direction(),
      this.query(),
      this.period(),
      this.rangeFrom(),
      this.rangeTo(),
    ].join('\n'),
  );
  /** Zero-based page the student went to; back to the first one when a filter changes. */
  protected readonly pickedPage = linkedSignal<string, number>({
    source: this.filterKey,
    computation: () => 0,
  });
  /** The page shown: the one the student went to, or the last one if the list got shorter. */
  protected readonly page = computed(() => {
    const openedId = this.openId();
    const openedIndex = openedId
      ? this.filtered().findIndex(movement => movement.id === openedId)
      : -1;
    if (openedIndex >= 0) return Math.floor(openedIndex / this.pageSize());
    const last = Math.max(0, Math.ceil(this.filtered().length / this.pageSize()) - 1);
    return Math.min(this.pickedPage(), last);
  });
  /** Movement the student opened; closed when a filter changes. */
  private readonly pickedOpenId = linkedSignal<string, string | null>({
    source: this.filterKey,
    computation: () => null,
  });
  /** Movement whose detail is open, while it is still in the list. */
  protected readonly openId = computed(() => {
    const id = this.pickedOpenId();
    return id !== null && this.filtered().some(movement => movement.id === id) ? id : null;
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
    groupMovementsByDay(
      this.pageMovements(),
      {
        today: this.text('accounting.movements.today'),
        yesterday: this.text('accounting.movements.yesterday'),
      },
      this.formatService,
    ).map(group => ({ ...group, net: this.dayNet(group.movements) })),
  );

  protected setPageSize(size: number): void {
    this.pageSize.set(size);
    this.pickedPage.set(0);
  }

  protected goToPage(page: number): void {
    this.pickedPage.set(page);
    this.pickedOpenId.set(null);
    this.opened.emit(null);
  }

  protected onResourceChange(value: string): void {
    if (isMovementResourceFilter(value)) {
      this.resource.set(value);
    }
  }

  protected onDirectionChange(value: string): void {
    const direction = MOVEMENT_DIRECTIONS.find(known => known === value);
    if (direction) {
      this.direction.set(direction);
    }
  }

  protected onPeriodChange(value: string): void {
    if (isMovementPeriod(value)) {
      this.period.set(value);
    }
  }

  protected clearFilters(): void {
    this.resource.set('all');
    this.direction.set('all');
    this.query.set('');
  }

  protected toggle(movement: WalletMovement): void {
    const open = this.openId() === movement.id ? null : movement;
    this.pickedOpenId.set(open?.id ?? null);
    this.opened.emit(open);
  }

  protected format(value: number): string {
    return this.formatService.number(value);
  }

  protected signed(value: number): string {
    if (value === 0) {
      return '0';
    }
    return `${value > 0 ? '+' : '−'}${this.formatService.number(Math.abs(value))}`;
  }

  protected time(movement: WalletMovement): string {
    return this.formatService.time(movement.occurredAt);
  }

  protected when(movement: WalletMovement): string {
    return this.formatService.dateTime(movement.occurredAt);
  }

  protected unit(movement: WalletMovement): string {
    if (movement.item) {
      const count = Math.abs(movement.amount) === 1 ? 'One' : 'Other';
      return this.text(`accounting.itemLedger.units.${movement.item.unit}${count}`);
    }
    return this.unitOf(movement.resource, movement.amount);
  }

  /** What a row moved, one entry per resource: the coins of a purchase and the item it gave. */
  protected parts(movement: WalletMovement): readonly WalletMovement[] {
    return movementParts(movement);
  }

  /** A row that moved nothing (a grade correction worth 0) says so under its 0. */
  protected unchanged(movement: WalletMovement): boolean {
    return isUnchanged(movement);
  }

  /**
   * "Saldo total 180" after a row, reserved coins included; null when it moved no coins. A text,
   * so a balance of 0 still shows: the template only checks for null.
   */
  protected balanceLabel(movement: WalletMovement): string | null {
    const balance = coinsBalanceOf(movement);
    if (balance === null) {
      return null;
    }
    this.i18n.lang();
    return this.i18n.t('accounting.movements.balanceAfter', { balance: this.format(balance) });
  }

  /**
   * The same balance for the detail, where "Saldo total" is its own term; null when it moved no
   * coins. A text, so a balance of 0 still shows.
   */
  protected balanceValue(movement: WalletMovement): string | null {
    const balance = coinsBalanceOf(movement);
    return balance === null ? null : this.format(balance);
  }

  /** The items a joined transaction gave, which its detail names without asking Mercado. */
  protected itemLegs(movement: WalletMovement): (WalletMovement & { item: ItemLedgerEntry })[] {
    return (movement.legs ?? []).filter(
      (leg): leg is WalletMovement & { item: ItemLedgerEntry } => !!leg.item,
    );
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
    const parts = movements.flatMap(movementParts);
    return resources
      .map(resource => ({
        resource,
        total: parts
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
