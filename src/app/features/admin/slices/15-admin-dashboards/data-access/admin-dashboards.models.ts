import { InjectionToken } from '@angular/core';
import { Observable, of } from 'rxjs';

export interface DashboardMetricSummary {
  readonly label: string;
  readonly value: number | string;
  readonly unit?: string;
}

export interface CourseMetricsData {
  readonly totalCourses: number;
  readonly activeCourses: number;
  readonly plannedCourses: number;
  readonly finishedCourses: number;
  readonly statusDistribution: readonly { readonly label: string; readonly value: number }[];
}

export interface UserMetricsData {
  readonly totalUsers: number;
  readonly activeUsers: number;
  readonly roleDistribution: readonly { readonly label: string; readonly value: number }[];
  readonly statusDistribution: readonly { readonly label: string; readonly value: number }[];
}

export interface CourseBalanceMetrics {
  readonly courseId: string;
  readonly courseName?: string;
  readonly coins: number;
  readonly lives: number;
}

export interface AccountingMetricsData {
  readonly totalCoins: number;
  readonly totalLives: number;
  readonly courseBalances: readonly CourseBalanceMetrics[];
}

/** Port for administrative accounting/economy data. Decoupled from personal student wallet. */
export interface AdminAccountingSource {
  getAccountingData(from?: string, to?: string): Observable<AccountingMetricsData>;
}

export const ADMIN_ACCOUNTING_SOURCE = new InjectionToken<AdminAccountingSource>(
  'ADMIN_ACCOUNTING_SOURCE',
  {
    providedIn: 'root',
    factory: (): AdminAccountingSource => ({
      getAccountingData: (_from?: string, _to?: string): Observable<AccountingMetricsData> =>
        of({
          totalCoins: 0,
          totalLives: 0,
          courseBalances: [],
        }),
    }),
  },
);
