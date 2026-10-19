import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DOCUMENT } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericDropdown,
  GenericEmptyState,
  GenericIcon,
  GenericSpinner,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';
import type { GenericMenuItem } from '@2026-p4-fe/ui';

import { map } from 'rxjs';

import { AccountingApiService } from '../../data-access/accounting-http/accounting-api.service';
import {
  CUSTOM_PERIOD,
  customWindow,
  periodMonths,
  periodStart,
  toWalletMovements,
} from '../../data-access/accounting-movements';
import type {
  MovementPeriod,
  MovementResourceFilter,
} from '../../data-access/accounting-movements';
import type { BackendHistoryPage } from '../../data-access/accounting-http/backend-accounting.dto';
import {
  equipmentRejectionKey,
  equipmentSaveErrorKey,
  toAccountingLoadError,
} from '../../data-access/accounting-error';
import type { CourseRef } from '../../data-access/accounting.models';
import { CourseAccountingService } from '../../data-access/course-accounting.service';
import { AccountingLoadErrorComponent } from '../../ui/accounting-load-error/accounting-load-error.component';
import { EconomyBreadcrumbComponent } from '../../../../core/layout/economy-breadcrumb/economy-breadcrumb.component';
import { EconomyInventoryComponent } from '../../ui/economy-inventory/economy-inventory.component';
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
 * full inventory with drag and drop. "Mercado" leads to the market of the course.
 */
@Component({
  selector: 'app-accounting-page',
  imports: [
    TPipe,
    GenericEmptyState,
    AccountingLoadErrorComponent,
    GenericDropdown,
    GenericIcon,
    GenericSpinner,
    GenericSubtitle,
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
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);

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

  /** True while the last equipment selection is being saved. */
  protected readonly savingEquipment = signal(false);
  /** Message key of the last save that did not go through; cleared when the course changes. */
  protected readonly equipmentError = linkedSignal<string | undefined, string | null>({
    source: this.courseId,
    computation: () => null,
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

  /**
   * Menu of the course picker, as in the market header: the trigger already names the
   * current course, so it lists the other enrolled ones (or says there are none).
   */
  protected readonly courseItems = computed((): GenericMenuItem[] => {
    this.i18n.lang();
    const others = this.data
      .courses()
      .filter(c => c.courseId !== this.courseId())
      .map(c => ({ id: c.courseId, label: c.courseName }));
    return others.length > 0
      ? others
      : [
          {
            id: 'no-other-courses',
            label: this.i18n.t('accounting.page.noOtherCourses'),
            disabled: true,
          },
        ];
  });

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

  protected onCourseChange(courseId: string): void {
    if (courseId === this.courseId()) {
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { course: courseId },
      queryParamsHandling: 'merge',
    });
  }

  /**
   * Gives the open course menu the width of its trigger. The kit draws the menu in a CDK
   * overlay outside this page, with a fixed minimum width and no input to match the trigger,
   * so it is sized once rendered. Runs on every click or key inside the picker; it does
   * nothing while the menu is closed (the trigger has no `aria-controls` then).
   * TODO(ui-kit#174): replace with the dropdown's own trigger-width option.
   */
  protected matchMenuWidth(event: Event): void {
    const trigger = (event.currentTarget as HTMLElement).querySelector<HTMLElement>(
      '[aria-haspopup="menu"]',
    );
    afterNextRender(
      () => {
        const menuId = trigger?.getAttribute('aria-controls');
        const menu = menuId ? this.document.getElementById(menuId) : null;
        if (trigger && menu) {
          const width = `${trigger.getBoundingClientRect().width}px`;
          menu.style.boxSizing = 'border-box';
          menu.style.minWidth = width;
          menu.style.width = width;
        }
      },
      { injector: this.injector },
    );
  }

  /** Retry of the picked course: the summary is read from the same course, so it goes too. */
  protected reloadCourse(): void {
    this.accounting.reload();
    if (this.isInventory()) {
      this.equipSummary.reload();
    }
  }

  /**
   * Saves the whole equipment selection of the backpack. The answer says which instances are
   * equipped now, so only the items change state, through their signals: rejected ones go back
   * to their group. A failed save asks for the inventory again, keeping the page on screen.
   */
  protected saveEquipment(itemInstanceIds: string[]): void {
    const courseId = this.courseId();
    if (!courseId) return;
    this.savingEquipment.set(true);
    this.equipmentError.set(null);
    this.api
      .replaceMyEquipment(courseId, itemInstanceIds)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.savingEquipment.set(false);
          if (result.rejected.length > 0) {
            this.equipmentError.set(equipmentRejectionKey(result.rejected));
          }
          this.accounting.applyEquipped(result.equipped);
          this.equipSummary.applyEquipped(result.equipped);
        },
        error: (error: unknown) => {
          this.savingEquipment.set(false);
          this.equipmentError.set(equipmentSaveErrorKey(error));
          this.accounting.reloadItems();
          this.equipSummary.reload();
        },
      });
  }

  protected filterBy(resource: MovementResourceFilter): void {
    this.resourceFilter.set(resource);
  }

  protected reloadMovements(): void {
    this.coinsResource.reload();
    this.livesResource.reload();
  }
}
