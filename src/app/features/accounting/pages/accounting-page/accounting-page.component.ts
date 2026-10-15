import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericEmptyState,
  GenericSpinner,
  GenericSubtitle,
  GenericTabs,
  GenericTitle,
} from '@2026-p4-fe/ui';
import type { GenericTabItem } from '@2026-p4-fe/ui';

import { finalize, map } from 'rxjs';

import { AccountingApiService } from '../../data-access/accounting-http/accounting-api.service';
import {
  MAX_EQUIPPED_INSTANCES,
  isEquipped,
  oneUnitOf,
  selectionWith,
  selectionWithout,
} from '../../data-access/accounting-stock';
import {
  CUSTOM_PERIOD,
  customWindow,
  periodMonths,
  periodStart,
  toWalletMovements,
} from '../../data-access/accounting-movements';
import type {
  MovementPeriod,
  MovementResource,
  MovementResourceFilter,
} from '../../data-access/accounting-movements';
import type {
  BackendEquipSelection,
  BackendHistoryPage,
} from '../../data-access/accounting-http/backend-accounting.dto';
import { toAccountingLoadError } from '../../data-access/accounting-error';
import type { AccountingItem, CourseRef } from '../../data-access/accounting.models';
import { CourseAccountingService } from '../../data-access/course-accounting.service';
import { AccountingLoadErrorComponent } from '../../ui/accounting-load-error/accounting-load-error.component';
import { EconomyBreadcrumbComponent } from '../../../../core/layout/economy-breadcrumb/economy-breadcrumb.component';
import { EconomyInventoryComponent } from '../../ui/economy-inventory/economy-inventory.component';
import type { EquipmentFeedback } from '../../ui/economy-inventory/economy-inventory.component';
import { EconomyNavComponent } from '../../../../core/layout/economy-nav/economy-nav.component';
import { PendingPurchasesComponent } from '../../ui/pending-purchases/pending-purchases.component';
import { EquipSummaryComponent } from '../../ui/equip-summary/equip-summary.component';
import { EconomyStatsComponent } from '../../ui/economy-stats/economy-stats.component';
import { WalletInventoryPanelComponent } from '../../ui/wallet-inventory-panel/wallet-inventory-panel.component';
import { WalletMovementsComponent } from '../../ui/wallet-movements/wallet-movements.component';
import { I18nPort, TPipe } from '../../../../core/i18n';

/**
 * Most movements requested per ledger, the maximum both history endpoints accept (a larger size
 * is a 400). The list filters, groups and pages them locally, so it pages only these: when a
 * ledger holds more, `truncatedAt` tells the list to say that the totals and pages are partial.
 */
const MOVEMENTS_PAGE_SIZE = 100;

/** True when the ledger holds more movements than the page received. */
function isCut(page: BackendHistoryPage<unknown> | undefined): boolean {
  return !!page && page.totalElements > page.content.length;
}

/**
 * Container page: economy of the current user. A course switcher drives the
 * lives / coins / XP strip, the wallet (movements + compact inventory) and the
 * full inventory, where the student equips items. "Mercado" leads to the market of the course.
 */
@Component({
  selector: 'app-accounting-page',
  imports: [
    TPipe,
    GenericEmptyState,
    AccountingLoadErrorComponent,
    GenericSpinner,
    GenericSubtitle,
    GenericTabs,
    GenericTitle,
    EconomyBreadcrumbComponent,
    EconomyInventoryComponent,
    EconomyNavComponent,
    EconomyStatsComponent,
    EquipSummaryComponent,
    PendingPurchasesComponent,
    WalletInventoryPanelComponent,
    WalletMovementsComponent,
  ],
  templateUrl: './accounting-page.component.html',
  styleUrl: './accounting-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountingPageComponent {
  private readonly data = inject(CourseAccountingService);
  private readonly api = inject(AccountingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  /** Enrollments of the student in Course: the list of courses the page offers. */
  protected readonly enrollments = this.data.enrollments;

  private readonly viewData = toSignal(
    this.route.data.pipe(map(data => data['view'] === 'inventory')),
    {
      initialValue: false,
    },
  );

  /** Section of the route: `/accounting` is the wallet, `/accounting/inventory` the inventory. */
  protected readonly isInventory = this.viewData;
  protected readonly section = computed(() =>
    this.isInventory()
      ? { label: this.label('accounting.page.inventory'), href: '/accounting/inventory' }
      : { label: this.label('accounting.page.wallet'), href: '/accounting' },
  );
  protected readonly period = signal<MovementPeriod>('3');
  /** Days of the custom period (`yyyy-mm-dd`), only used while the period is `custom`. */
  protected readonly rangeFrom = signal('');
  protected readonly rangeTo = signal('');
  /** The course lives in the URL (`?course=`) so wallet and inventory share it and links keep it. */
  private readonly courseParam = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get('course'))),
    { initialValue: null },
  );

  /** The course named by the URL, or the first one while none is named (or it disappeared). */
  protected readonly selected = computed((): CourseRef | undefined => {
    const courses = this.data.courses();
    return courses.find(c => c.courseId === this.courseParam()) ?? courses[0];
  });

  /** A computed so the filter below only resets when the id changes, not on every refresh. */
  private readonly courseId = computed(() => this.selected()?.courseId);

  /** Accounting of the picked course, read from Accounting and Roadmap. */
  protected readonly accounting = this.data.courseAccounting(() => this.courseId());
  protected readonly course = this.accounting.value;

  /** Equipment summary of the picked course; only asked for in the inventory view. */
  protected readonly equipSummary = this.data.equipSummary(() =>
    this.isInventory() ? this.courseId() : undefined,
  );
  protected readonly equipSummaryError = computed(() => {
    const error = this.equipSummary.error();
    return error ? toAccountingLoadError(error) : undefined;
  });

  /** Coins reserved by Market orders in progress; only asked for in the wallet view. */
  protected readonly pendingPurchases = this.data.pendingPurchases(() =>
    this.isInventory() ? undefined : this.courseId(),
  );
  protected readonly pendingPurchasesError = computed(() => {
    const error = this.pendingPurchases.error();
    return error ? toAccountingLoadError(error) : undefined;
  });

  /** Why the list of courses could not be read, explained without the backend message. */
  protected readonly coursesError = computed(() => {
    const error = this.enrollments.error();
    return error ? toAccountingLoadError(error) : undefined;
  });
  /** Why the picked course could not be read: no account yet, forbidden or unavailable. */
  protected readonly courseError = computed(() => {
    const error = this.accounting.error();
    return error ? toAccountingLoadError(error) : undefined;
  });

  /** Narrowed by the stats shortcuts; goes back to "all" whenever the course changes, however it changed. */
  protected readonly resourceFilter = linkedSignal<string | undefined, MovementResourceFilter>({
    source: this.courseId,
    computation: () => 'all',
  });

  /** An equipment selection is being saved; the inventory disables its controls meanwhile. */
  protected readonly equipSaving = signal(false);
  /**
   * The inventory stays disabled until the reload after a save ends too: the next request
   * replaces the whole selection, so it must start from what Accounting answered last.
   */
  protected readonly equipBusy = computed(
    () => this.equipSaving() || this.accounting.isLoading() || this.equipSummary.isLoading(),
  );
  /** Outcome of the last equipment change; cleared whenever the course changes. */
  protected readonly equipFeedback = linkedSignal<string | undefined, EquipmentFeedback | null>({
    source: this.courseId,
    computation: () => null,
  });

  protected readonly courseTabs = computed<GenericTabItem[]>(() =>
    this.data.courses().map(c => ({ id: c.courseId, label: c.courseName })),
  );

  /** Window of the custom range, or why it cannot be asked for yet; undefined for a fixed period. */
  private readonly customRange = computed(() => {
    const period = this.period();
    return period === CUSTOM_PERIOD ? customWindow(this.rangeFrom(), this.rangeTo()) : undefined;
  });
  /** Why the custom range is not asked for yet, for the list to explain it. */
  protected readonly rangeProblem = computed(() => {
    const range = this.customRange();
    return typeof range === 'string' ? range : undefined;
  });

  /** Window of the picked period; undefined while a custom range is incomplete or invalid. */
  private readonly movementsWindow = computed(() => {
    const period = this.period();
    if (period === CUSTOM_PERIOD) {
      const range = this.customRange();
      return typeof range === 'string' ? undefined : range;
    }
    return { from: periodStart(periodMonths(period)) };
  });

  private readonly movementsQuery = computed(() => {
    const courseId = this.courseId();
    const window = this.movementsWindow();
    return courseId && window ? { courseId, size: MOVEMENTS_PAGE_SIZE, ...window } : undefined;
  });

  private readonly coinsResource = this.api.myCoinsMovementsResource(() => this.movementsQuery());
  private readonly livesResource = this.api.myLivesMovementsResource(() => this.movementsQuery());

  protected readonly movements = computed(() =>
    toWalletMovements(
      this.coinsResource.value()?.content ?? [],
      this.livesResource.value()?.content ?? [],
      key => this.label(key),
    ),
  );
  /** The count received when either ledger was cut, so the list states how many were shown. */
  protected readonly truncatedAt = computed(() => {
    const coins = this.coinsResource.value();
    const lives = this.livesResource.value();
    const cuts = [
      isCut(coins) ? coins!.content.length : 0,
      isCut(lives) ? lives!.content.length : 0,
    ].filter(len => len > 0);
    return cuts.length > 0 ? Math.max(...cuts) : null;
  });
  protected readonly movementsLoading = computed(
    () => this.coinsResource.isLoading() || this.livesResource.isLoading(),
  );
  protected readonly movementsError = computed(
    () => !!this.coinsResource.error() || !!this.livesResource.error(),
  );

  /** Translation that follows the active language. */
  private label(key: string): string {
    this.i18n.lang();
    return this.i18n.t(key);
  }

  protected goToInventory(): void {
    const courseId = this.courseId();
    void this.router.navigate(['/accounting/inventory'], {
      queryParams: courseId ? { course: courseId } : undefined,
    });
  }

  protected goToMarket(): void {
    const courseId = this.courseId();
    if (courseId) {
      void this.router.navigate(['/marketplace/course', courseId]);
    }
  }

  protected onCourseChange(tab: GenericTabItem): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { course: tab.id },
      queryParamsHandling: 'merge',
    });
  }

  /** Retry of the picked course: the summary is read from the same course, so it goes too. */
  protected reloadCourse(): void {
    this.accounting.reload();
    if (this.isInventory()) {
      this.equipSummary.reload();
    }
  }

  /** Equips one unit of `item`: Accounting gets the complete selection with that unit added. */
  protected equipItem(item: AccountingItem): void {
    const unit = oneUnitOf(item);
    const course = this.course();
    if (!unit || !course) return;
    const selection = selectionWith(course.equippedItems, unit);
    if (selection.length > MAX_EQUIPPED_INSTANCES) {
      this.equipFeedback.set({
        tone: 'warning',
        text: this.i18n.t('accounting.inventory.equipLimit', { max: MAX_EQUIPPED_INSTANCES }),
      });
      return;
    }
    this.saveEquipment(selection, item, unit, 'equip');
  }

  /** Unequips one unit of `item`: Accounting gets the complete selection without it. */
  protected unequipItem(item: AccountingItem): void {
    const unit = oneUnitOf(item);
    const course = this.course();
    if (!unit || !course || !isEquipped(course.equippedItems, item)) return;
    this.saveEquipment(selectionWithout(course.equippedItems, unit), item, unit, 'unequip');
  }

  /**
   * Saves a selection and refreshes the inventory and its summary, which carry the new state.
   * One request at a time: the inventory is disabled until this one and its reload end. An
   * answer for a course the student already left is dropped, so it never shows on another one.
   */
  private saveEquipment(
    selection: string[],
    item: AccountingItem,
    unit: string,
    action: 'equip' | 'unequip',
  ): void {
    const courseId = this.courseId();
    if (!courseId || this.equipBusy()) return;
    this.equipSaving.set(true);
    this.equipFeedback.set(null);
    this.api
      .replaceMyEquipment(courseId, selection)
      .pipe(
        finalize(() => this.equipSaving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: result => {
          if (this.courseId() !== courseId) return;
          this.equipFeedback.set(this.equipOutcome(result, item, unit, action));
          this.accounting.reloadItems();
          this.equipSummary.reload();
        },
        error: (error: unknown) => {
          if (this.courseId() !== courseId) return;
          this.equipFeedback.set(this.equipFailure(error));
        },
      });
  }

  /** What to tell the student once Accounting answered: done, or why the unit was rejected. */
  private equipOutcome(
    result: BackendEquipSelection,
    item: AccountingItem,
    unit: string,
    action: 'equip' | 'unequip',
  ): EquipmentFeedback {
    const name = item.name;
    const rejection = result.rejected.find(rejected => rejected.itemInstanceId === unit);
    if (rejection) {
      const key =
        rejection.reason === 'ITEM_NOT_OWNED_BY_STUDENT'
          ? 'accounting.inventory.rejectedNotOwned'
          : 'accounting.inventory.rejectedNotAvailable';
      return { tone: 'warning', text: this.i18n.t(key, { name }) };
    }
    const key =
      action === 'equip'
        ? 'accounting.inventory.equippedDone'
        : 'accounting.inventory.unequippedDone';
    return { tone: 'success', text: this.i18n.t(key, { name }) };
  }

  /** A failed save, explained without the backend message; the request id helps support find it. */
  private equipFailure(error: unknown): EquipmentFeedback {
    const failure = toAccountingLoadError(error);
    if (failure.code === 'ACCOUNT_INACTIVE') {
      return { tone: 'danger', text: this.i18n.t('accounting.inventory.accountInactive') };
    }
    const text = failure.requestId
      ? this.i18n.t('accounting.inventory.saveErrorWithId', { requestId: failure.requestId })
      : this.i18n.t('accounting.inventory.saveError');
    return { tone: 'danger', text };
  }

  protected filterBy(resource: MovementResource): void {
    this.resourceFilter.set(resource);
  }

  protected reloadMovements(): void {
    this.coinsResource.reload();
    this.livesResource.reload();
  }
}
