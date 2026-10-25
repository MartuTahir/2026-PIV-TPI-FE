import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, tap } from 'rxjs';

import {
  GenericCallout,
  GenericCard,
  GenericChartPoint,
  GenericSkeleton,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PageComponent } from '../../../../../../core/layout/page/page.component';
import { DashboardAccessibleChartComponent } from '../../../../../dashboard/ui/dashboard-accessible-chart/dashboard-accessible-chart.component';
import { AdminDashboardsService } from '../../data-access/admin-dashboards.service';
import {
  AccountingMetricsData,
  CourseMetricsData,
  UserMetricsData,
} from '../../data-access/admin-dashboards.models';

export type DashboardTab = 'courses' | 'users' | 'accounting';

@Component({
  selector: 'app-admin-dashboards-page',
  standalone: true,
  imports: [
    PageComponent,
    GenericCallout,
    GenericCard,
    GenericSkeleton,
    GenericTabs,
    TPipe,
    DashboardAccessibleChartComponent,
  ],
  templateUrl: './admin-dashboards-page.component.html',
  styleUrl: './admin-dashboards-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminDashboardsPageComponent {
  private readonly dashboardsService = inject(AdminDashboardsService);
  private readonly i18n = inject(I18nPort);

  readonly selectedTab = signal<DashboardTab>('courses');

  readonly usersLoading = signal(true);
  readonly usersError = signal<string | null>(null);

  readonly coursesState = this.dashboardsService.courseCatalogState;

  private readonly initialCourseMetrics: CourseMetricsData = {
    totalCourses: 0,
    activeCourses: 0,
    plannedCourses: 0,
    finishedCourses: 0,
    statusDistribution: [],
  };

  private readonly initialUserMetrics: UserMetricsData = {
    totalUsers: 0,
    activeUsers: 0,
    roleDistribution: [],
    statusDistribution: [],
  };

  private readonly initialAccountingMetrics: AccountingMetricsData = {
    totalCoins: 0,
    totalLives: 0,
    courseBalances: [],
  };

  readonly courseMetrics = toSignal(this.dashboardsService.getCourseMetrics(), {
    initialValue: this.initialCourseMetrics,
  });

  readonly userMetrics = toSignal(
    this.dashboardsService.getUserMetrics().pipe(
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
    {
      initialValue: this.initialUserMetrics,
    },
  );

  readonly accountingMetrics = toSignal(this.dashboardsService.getAccountingMetrics(), {
    initialValue: this.initialAccountingMetrics,
  });

  readonly tabs = computed<GenericTabItem[]>(() => [
    { id: 'courses', label: this.i18n.t('admin.dashboards.tabs.courses') },
    { id: 'users', label: this.i18n.t('admin.dashboards.tabs.users') },
    { id: 'accounting', label: this.i18n.t('admin.dashboards.tabs.accounting') },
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

  onTabSelected(tabId: string): void {
    this.selectedTab.set(tabId as DashboardTab);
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
}
