import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, filter, of, switchMap, tap } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericChartPoint,
  GenericInput,
  GenericSkeleton,
  GenericTabItem,
  GenericTabs,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { todayIsoDate, weekAgoIsoDate } from '../../../../utils/date-range.util';
import { DashboardAccessibleChartComponent } from '../../../../../dashboard/ui/dashboard-accessible-chart/dashboard-accessible-chart.component';
import { AdminDashboardsService } from '../../data-access/admin-dashboards.service';
import {
  AccountingMetricsData,
  CourseMetricsData,
  MarketMetricsData,
  UserMetricsData,
} from '../../data-access/admin-dashboards.models';
import { ADMIN_DASHBOARDS_HELP_TOPICS } from '../../help-topics';

export type DashboardTab = 'courses' | 'users' | 'accounting' | 'market';

@Component({
  selector: 'app-admin-dashboards-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericInput,
    GenericSkeleton,
    GenericTabs,
    GenericTitle,
    TPipe,
    DashboardAccessibleChartComponent,
    HelpHintComponent,
  ],
  templateUrl: './admin-dashboards-page.component.html',
  styleUrl: './admin-dashboards-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminDashboardsPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly dashboardsService = inject(AdminDashboardsService);
  private readonly i18n = inject(I18nPort);

  protected readonly help = ADMIN_DASHBOARDS_HELP_TOPICS;

  readonly selectedTab = signal<DashboardTab>(this.initialTab());

  readonly usersLoading = signal(true);
  readonly usersError = signal<string | null>(null);

  readonly marketLoading = signal(true);
  readonly marketError = signal<string | null>(null);

  readonly coursesState = this.dashboardsService.courseCatalogState;

  // Date filters with 1-week default
  readonly fromDate = signal<string>(weekAgoIsoDate());
  readonly toDate = signal<string>(todayIsoDate());
  readonly today = signal<string>(todayIsoDate());

  readonly dateRangeError = computed<string | null>(() => {
    this.i18n.lang();
    const from = this.fromDate();
    const to = this.toDate();
    const today = this.today();

    if (!from || !to) {
      return this.i18n.t('admin.dashboards.filters.missing');
    }
    if (to < from) {
      return this.i18n.t('admin.dashboards.filters.reversed');
    }
    if (from > today || to > today) {
      return this.i18n.t('admin.dashboards.filters.future');
    }
    return null;
  });

  readonly hasCustomFilter = computed<boolean>(() => {
    return this.fromDate() !== weekAgoIsoDate() || this.toDate() !== todayIsoDate();
  });

  private readonly initialCourseMetrics: CourseMetricsData = {
    totalCourses: 0,
    activeCourses: 0,
    plannedCourses: 0,
    finishedCourses: 0,
    statusDistribution: [],
    totalEnrollments: 0,
    activeEnrollments: 0,
    totalProfessors: 0,
  };

  private readonly initialUserMetrics: UserMetricsData = {
    totalUsers: 0,
    activeUsers: 0,
    roleDistribution: [],
    statusDistribution: [],
    activeLast24h: 0,
    activeLast7d: 0,
    activeLast30d: 0,
    twoFactorEnabledPct: 0,
    signups: [],
  };

  private readonly initialAccountingMetrics: AccountingMetricsData = {
    totalCoins: 0,
    totalLives: 0,
    courseBalances: [],
    coinsEarned: 0,
    coinsSpent: 0,
    coinsInCirculation: 0,
    coinsReserved: 0,
    avgCoinsPerStudent: 0,
    livesLost: 0,
    studentsWithoutLives: 0,
    cohortsWithAccounts: 0,
  };

  private readonly initialMarketMetrics: MarketMetricsData = {
    coursesWithSales: 0,
    totalSales: 0,
    confirmedOrders: 0,
    failedOrders: 0,
    grossRevenue: 0,
    activeOffers: 0,
    orderStatusDistribution: [],
  };

  private readonly queryRange = computed(() => {
    if (this.dateRangeError() !== null) {
      return null;
    }
    return { from: this.fromDate(), to: this.toDate() };
  });

  private readonly queryRange$ = toObservable(this.queryRange);

  readonly courseMetrics = toSignal(
    this.queryRange$.pipe(
      filter((range): range is { from: string; to: string } => range !== null),
      switchMap(range =>
        this.dashboardsService
          .getCourseMetrics(range.from, range.to)
          .pipe(catchError(() => of(this.initialCourseMetrics))),
      ),
    ),
    {
      initialValue: this.initialCourseMetrics,
    },
  );

  readonly userMetrics = toSignal(
    this.queryRange$.pipe(
      filter((range): range is { from: string; to: string } => range !== null),
      tap(() => {
        this.usersLoading.set(true);
        this.usersError.set(null);
      }),
      switchMap(range =>
        this.dashboardsService.getUserMetrics(range.from, range.to).pipe(
          tap({
            next: () => {
              this.usersLoading.set(false);
              this.usersError.set(null);
            },
            error: () => {
              this.usersLoading.set(false);
              this.usersError.set(this.i18n.t('admin.dashboards.users.error'));
            },
          }),
          catchError(() => of(this.initialUserMetrics)),
        ),
      ),
    ),
    {
      initialValue: this.initialUserMetrics,
    },
  );

  readonly accountingMetrics = toSignal(
    this.queryRange$.pipe(
      filter((range): range is { from: string; to: string } => range !== null),
      switchMap(range =>
        this.dashboardsService
          .getAccountingMetrics(range.from, range.to)
          .pipe(catchError(() => of(this.initialAccountingMetrics))),
      ),
    ),
    {
      initialValue: this.initialAccountingMetrics,
    },
  );

  readonly marketMetrics = toSignal(
    this.queryRange$.pipe(
      filter((range): range is { from: string; to: string } => range !== null),
      tap(() => {
        this.marketLoading.set(true);
        this.marketError.set(null);
      }),
      switchMap(range =>
        this.dashboardsService.getMarketMetrics(range.from, range.to).pipe(
          tap({
            next: () => {
              this.marketLoading.set(false);
              this.marketError.set(null);
            },
            error: () => {
              this.marketLoading.set(false);
              this.marketError.set(this.i18n.t('admin.dashboards.market.error'));
            },
          }),
          catchError(() => of(this.initialMarketMetrics)),
        ),
      ),
    ),
    {
      initialValue: this.initialMarketMetrics,
    },
  );

  readonly tabs = computed<GenericTabItem[]>(() => [
    { id: 'courses', label: this.i18n.t('admin.dashboards.tabs.courses') },
    { id: 'users', label: this.i18n.t('admin.dashboards.tabs.users') },
    { id: 'accounting', label: this.i18n.t('admin.dashboards.tabs.accounting') },
    { id: 'market', label: this.i18n.t('admin.dashboards.tabs.market') },
  ]);

  readonly courseChartPoints = computed<GenericChartPoint[]>(() => {
    this.i18n.lang();
    return this.courseMetrics().statusDistribution.map(item => ({
      label: this.translateCourseStatus(item.label),
      value: item.value,
    }));
  });

  readonly userRoleChartPoints = computed<GenericChartPoint[]>(() => {
    this.i18n.lang();
    return this.userMetrics().roleDistribution.map(item => ({
      label: this.translateRole(item.label),
      value: item.value,
    }));
  });

  readonly userStatusChartPoints = computed<GenericChartPoint[]>(() => {
    this.i18n.lang();
    return this.userMetrics().statusDistribution.map(item => ({
      label: this.translateAccountStatus(item.label),
      value: item.value,
    }));
  });

  readonly accountingChartPoints = computed<GenericChartPoint[]>(() =>
    this.accountingMetrics().courseBalances.map(item => ({
      label: item.courseName ?? item.courseId,
      value: item.coins,
    })),
  );

  readonly marketChartPoints = computed<GenericChartPoint[]>(() => {
    this.i18n.lang();
    return this.marketMetrics().orderStatusDistribution.map(item => ({
      label: this.translateMarketOrderStatus(item.label),
      value: item.value,
    }));
  });

  onTabSelected(tabId: string): void {
    this.selectedTab.set(tabId as DashboardTab);
  }

  private initialTab(): DashboardTab {
    const tab = this.route.snapshot.queryParamMap.get('tab');
    return tab === 'users' || tab === 'accounting' || tab === 'market' ? tab : 'courses';
  }

  setFromDate(value: string): void {
    this.fromDate.set(value);
  }

  setToDate(value: string): void {
    this.toDate.set(value);
  }

  resetDates(): void {
    this.fromDate.set(weekAgoIsoDate());
    this.toDate.set(todayIsoDate());
  }

  refreshToday(): void {
    this.today.set(todayIsoDate());
  }

  private translateCourseStatus(status: string): string {
    const normalized = this.normalizeCourseStatus(status);
    const key = `admin.dashboards.courseStatuses.${normalized}`;
    const translated = this.i18n.t(key);
    return translated !== key ? translated : status;
  }

  private normalizeCourseStatus(status: string): string {
    const upper = (status ?? '').trim().toUpperCase();
    if (upper === 'ACTIVE' || upper === 'ACTIVOS' || upper === 'ACTIVO') {
      return 'ACTIVE';
    }
    if (
      upper === 'DRAFT' ||
      upper === 'BORRADOR' ||
      upper === 'PLANIFICADOS' ||
      upper === 'PLANIFICADO'
    ) {
      return 'DRAFT';
    }
    if (
      upper === 'ARCHIVED' ||
      upper === 'ARCHIVADOS' ||
      upper === 'FINALIZADOS' ||
      upper === 'FINALIZADO'
    ) {
      return 'ARCHIVED';
    }
    return upper;
  }

  private translateRole(role: string): string {
    const key = `admin.dashboards.roles.${role}`;
    const translated = this.i18n.t(key);
    return translated !== key ? translated : role;
  }

  private translateAccountStatus(status: string): string {
    const key = `admin.dashboards.userStatuses.${status}`;
    const translated = this.i18n.t(key);
    return translated !== key ? translated : status;
  }

  private translateMarketOrderStatus(status: string): string {
    const key = `admin.dashboards.marketOrderStatuses.${status}`;
    const translated = this.i18n.t(key);
    return translated !== key ? translated : status;
  }
}
