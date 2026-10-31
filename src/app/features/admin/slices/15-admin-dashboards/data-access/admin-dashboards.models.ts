import { InjectionToken, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpAdminAccountingSource } from './http-admin-accounting-source.service';

export interface DashboardMetricSummary {
  readonly label: string;
  readonly value: number | string;
  readonly unit?: string;
}

/** External contract DTO from tpi-course#199: GET /api/course/course-cohorts/summary */
export interface CourseCohortsSummaryDto {
  readonly cohorts: {
    readonly total: number;
    readonly byStatus: Record<string, number>;
  };
  readonly enrollments: {
    readonly total: number;
    readonly active: number;
  };
  readonly professors: {
    readonly total: number;
  };
}

/** External contract DTO from tpi-users#196: GET /api/users/admin/stats */
export interface UserAdminStatsDto {
  readonly users: {
    readonly total: number;
    readonly byRole: Record<string, number>;
    readonly byStatus: Record<string, number>;
  };
  readonly activeUsers: {
    readonly last24h: number;
    readonly last7d: number;
    readonly last30d: number;
  };
  readonly signups: readonly { readonly period: string; readonly count: number }[];
  readonly twoFactorEnabledPct: number;
}

/** External contract DTO from tpi-accounting#374: GET /api/accounting/economy/summary */
export interface EconomySummaryDto {
  readonly cohorts: {
    readonly withAccounts: number;
  };
  readonly coins: {
    readonly earned: number;
    readonly spent: number;
    readonly inCirculation: number;
    readonly reserved: number;
    readonly averagePerStudent: number;
  };
  readonly lives: {
    readonly lostTotal: number;
    readonly studentsWithoutLives: number;
    readonly averagePerStudent: number;
  };
}

/** External contract DTO from tpi-market#272: GET /api/market/sales/summary */
export interface MarketSalesSummaryDto {
  readonly coursesWithSales: number;
  readonly totalSales: number;
  readonly confirmedOrders: number;
  readonly failedOrders: number;
  readonly grossRevenue: number;
  readonly activeOffers: number;
}

export interface CourseMetricsData {
  readonly totalCourses: number;
  readonly activeCourses: number;
  readonly plannedCourses: number;
  readonly finishedCourses: number;
  readonly statusDistribution: readonly { readonly label: string; readonly value: number }[];
  readonly totalEnrollments: number;
  readonly activeEnrollments: number;
  readonly totalProfessors: number;
}

/**
 * A `null` figure is "not available": the source did not report it. It is never shown as 0,
 * which would read as a measured zero (the fallbacks, for one, cannot measure the activity
 * windows or the two-factor adoption).
 */
export interface UserMetricsData {
  readonly totalUsers: number;
  readonly activeUsers: number;
  readonly roleDistribution: readonly { readonly label: string; readonly value: number }[];
  readonly statusDistribution: readonly { readonly label: string; readonly value: number }[];
  readonly activeLast24h: number | null;
  readonly activeLast7d: number | null;
  readonly activeLast30d: number | null;
  readonly twoFactorEnabledPct: number | null;
  readonly signups: readonly { readonly period: string; readonly count: number }[];
}

export interface CourseBalanceMetrics {
  readonly courseId: string;
  readonly courseName?: string;
  readonly coins: number;
  readonly lives: number;
}

/** A `null` figure is "not available": the backend omitted it, which is not the same as 0. */
export interface AccountingMetricsData {
  readonly totalCoins: number | null;
  readonly totalLives: number | null;
  readonly courseBalances: readonly CourseBalanceMetrics[];
  readonly coinsEarned: number | null;
  readonly coinsSpent: number | null;
  readonly coinsInCirculation: number | null;
  readonly coinsReserved: number | null;
  readonly avgCoinsPerStudent: number | null;
  readonly livesLost: number | null;
  readonly studentsWithoutLives: number | null;
  readonly cohortsWithAccounts: number | null;
}

export interface MarketMetricsData {
  readonly coursesWithSales: number;
  readonly totalSales: number;
  readonly confirmedOrders: number;
  readonly failedOrders: number;
  readonly grossRevenue: number;
  readonly activeOffers: number;
  readonly orderStatusDistribution: readonly { readonly label: string; readonly value: number }[];
}

/** Port for administrative accounting/economy data. Decoupled from personal student wallet. */
export interface AdminAccountingSource {
  getAccountingData(
    from?: string,
    to?: string,
    courseId?: string,
  ): Observable<AccountingMetricsData>;
}

/**
 * The platform's accounting totals. No service publishes them yet, so there is no source by
 * default (null) and the dashboards hide their accounting tab: showing zeros would read as an
 * economy where nothing moved. Providing a real implementation shows the tab again.
 */
export const ADMIN_ACCOUNTING_SOURCE = new InjectionToken<AdminAccountingSource>(
  'ADMIN_ACCOUNTING_SOURCE',
  {
    providedIn: 'root',
    factory: (): AdminAccountingSource => inject(HttpAdminAccountingSource),
  },
);
