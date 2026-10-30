import { Injectable, Injector, computed, inject } from '@angular/core';
import { HttpContext, HttpParams } from '@angular/common/http';
import { toObservable } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of, switchMap } from 'rxjs';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import {
  AdminCourseCatalogService,
  CourseCatalogEntry,
} from '../../../data-access/admin-course-catalog.service';
import { AdminUsersService } from '../../../data-access/admin-users.service';
import { AdminUser } from '../../../data-access/admin-users.model';
import {
  ADMIN_ACCOUNTING_SOURCE,
  AccountingMetricsData,
  CourseCohortsSummaryDto,
  CourseMetricsData,
  MarketMetricsData,
  MarketSalesSummaryDto,
  UserAdminStatsDto,
  UserMetricsData,
} from './admin-dashboards.models';

function extractIsoDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  return /^\d{4}-\d{2}-\d{2}/.test(trimmed) ? trimmed.slice(0, 10) : '';
}

@Injectable({ providedIn: 'root' })
export class AdminDashboardsService {
  private readonly courseCatalog = inject(AdminCourseCatalogService);
  private readonly usersService = inject(AdminUsersService);
  private readonly accountingSource = inject(ADMIN_ACCOUNTING_SOURCE);
  private readonly injector = inject(Injector);
  private readonly http = inject(HttpGenericService);

  readonly courseCatalogState = computed(() => this.courseCatalog.state());

  getCourseMetrics(from?: string, to?: string, courseId?: string): Observable<CourseMetricsData> {
    this.courseCatalog.ensureLoaded();
    return toObservable(this.courseCatalog.entries, { injector: this.injector }).pipe(
      switchMap(courses => {
        const isFiltered = Boolean(from ?? to ?? courseId);
        let filtered = courses;
        if (from || to) {
          filtered = filtered.filter(c => this.isCourseInRange(c, from, to));
        }
        if (courseId) {
          filtered = filtered.filter(c => c.id === courseId);
        }

        const total = filtered.length;
        const active = filtered.filter(c => c.status === 'ACTIVE').length;
        const planned = filtered.filter(c => c.status === 'DRAFT').length;
        const finished = filtered.filter(c => c.status === 'ARCHIVED').length;

        const fallbackDistribution: { label: string; value: number }[] = [];
        if (active > 0) fallbackDistribution.push({ label: 'ACTIVE', value: active });
        if (planned > 0) fallbackDistribution.push({ label: 'DRAFT', value: planned });
        if (finished > 0) fallbackDistribution.push({ label: 'ARCHIVED', value: finished });

        const fallbackMetrics: CourseMetricsData = {
          totalCourses: total,
          activeCourses: active,
          plannedCourses: planned,
          finishedCourses: finished,
          statusDistribution: fallbackDistribution,
          totalEnrollments: 0,
          activeEnrollments: 0,
          totalProfessors: 0,
        };

        let params = new HttpParams();
        if (from) {
          params = params.set('from', from);
        }
        if (to) {
          params = params.set('to', to);
        }
        if (courseId) {
          params = params.set('courseId', courseId);
        }

        return this.http
          .get<CourseCohortsSummaryDto>(API.courseCohortsSummary, {
            params,
            context: new HttpContext().set(SKIP_ERROR_TOAST, true),
          })
          .pipe(
            map(summary => {
              const byStatus = summary.cohorts?.byStatus ?? {};
              const summaryActive = byStatus['ACTIVE'] ?? byStatus['ACTIVO'] ?? active;
              const summaryDraft =
                byStatus['DRAFT'] ?? byStatus['BORRADOR'] ?? byStatus['PLANIFICADO'] ?? planned;
              const summaryArchived =
                byStatus['ARCHIVED'] ?? byStatus['ARCHIVADO'] ?? byStatus['FINALIZADO'] ?? finished;
              const distribution = Object.entries(byStatus).map(([label, value]) => ({
                label,
                value,
              }));

              return {
                totalCourses: isFiltered ? total : (summary.cohorts?.total ?? total),
                activeCourses: isFiltered ? active : summaryActive,
                plannedCourses: isFiltered ? planned : summaryDraft,
                finishedCourses: isFiltered ? finished : summaryArchived,
                statusDistribution:
                  isFiltered || distribution.length === 0
                    ? fallbackMetrics.statusDistribution
                    : distribution,
                totalEnrollments: summary.enrollments?.total ?? 0,
                activeEnrollments: summary.enrollments?.active ?? 0,
                totalProfessors: summary.professors?.total ?? 0,
              };
            }),
            catchError(() => of(fallbackMetrics)),
          );
      }),
    );
  }

  getUserMetrics(from?: string, to?: string, courseId?: string): Observable<UserMetricsData> {
    let params = new HttpParams();
    if (from) {
      params = params.set('from', from);
    }
    if (to) {
      params = params.set('to', to);
    }
    if (courseId) {
      params = params.set('courseId', courseId);
    }

    return this.http
      .get<UserAdminStatsDto>(API.adminUserStats, {
        params,
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(
        map(stats => {
          const roleDistribution = Object.entries(stats.users?.byRole ?? {}).map(
            ([label, value]) => ({ label, value }),
          );
          const statusDistribution = Object.entries(stats.users?.byStatus ?? {}).map(
            ([label, value]) => ({ label, value }),
          );
          return {
            totalUsers: stats.users?.total ?? 0,
            activeUsers: stats.activeUsers?.last30d ?? 0,
            roleDistribution,
            statusDistribution,
            activeLast24h: stats.activeUsers?.last24h ?? 0,
            activeLast7d: stats.activeUsers?.last7d ?? 0,
            activeLast30d: stats.activeUsers?.last30d ?? 0,
            twoFactorEnabledPct: stats.twoFactorEnabledPct ?? 0,
            signups: stats.signups ?? [],
          };
        }),
        catchError(() => this.fallbackUserMetrics(from, to, courseId)),
      );
  }

  getAccountingMetrics(
    from?: string,
    to?: string,
    courseId?: string,
  ): Observable<AccountingMetricsData> {
    return courseId
      ? this.accountingSource.getAccountingData(from, to, courseId)
      : this.accountingSource.getAccountingData(from, to);
  }

  getMarketMetrics(from?: string, to?: string, courseId?: string): Observable<MarketMetricsData> {
    let params = new HttpParams();
    if (from) {
      params = params.set('from', from);
    }
    if (to) {
      params = params.set('to', to);
    }
    if (courseId) {
      params = params.set('courseId', courseId);
    }

    return this.http
      .get<MarketSalesSummaryDto>(API.marketSalesSummary, {
        params,
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(
        map(dto => ({
          coursesWithSales: dto.coursesWithSales ?? 0,
          totalSales: dto.totalSales ?? 0,
          confirmedOrders: dto.confirmedOrders ?? 0,
          failedOrders: dto.failedOrders ?? 0,
          grossRevenue: dto.grossRevenue ?? 0,
          activeOffers: dto.activeOffers ?? 0,
          orderStatusDistribution: [
            { label: 'CONFIRMED', value: dto.confirmedOrders ?? 0 },
            { label: 'FAILED', value: dto.failedOrders ?? 0 },
          ],
        })),
      );
  }

  private fallbackUserMetrics(
    from?: string,
    to?: string,
    courseId?: string,
  ): Observable<UserMetricsData> {
    if (courseId) {
      return this.http
        .get<{ content?: { role?: string; status?: string }[]; totalElements?: number }>(
          `/api/course/course-cohorts/${encodeURIComponent(courseId)}/participants?page=0&size=100`,
          { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
        )
        .pipe(
          map(res => {
            const participants = res.content ?? [];
            const total = res.totalElements ?? participants.length;
            const active = participants.filter(
              p => (p.status ?? '').toUpperCase() === 'ACTIVE',
            ).length;

            const roleCounts = participants.reduce<Record<string, number>>((acc, p) => {
              const role = p.role ?? 'STUDENT';
              acc[role] = (acc[role] ?? 0) + 1;
              return acc;
            }, {});

            const statusCounts = participants.reduce<Record<string, number>>((acc, p) => {
              const status = (p.status ?? 'ACTIVE').toUpperCase();
              acc[status] = (acc[status] ?? 0) + 1;
              return acc;
            }, {});

            return {
              totalUsers: total,
              activeUsers: active,
              roleDistribution: Object.entries(roleCounts).map(([label, value]) => ({
                label,
                value,
              })),
              statusDistribution: Object.entries(statusCounts).map(([label, value]) => ({
                label,
                value,
              })),
              activeLast24h: active,
              activeLast7d: active,
              activeLast30d: active,
              twoFactorEnabledPct: 0,
              signups: [],
            };
          }),
          catchError(() =>
            of({
              totalUsers: 0,
              activeUsers: 0,
              roleDistribution: [],
              statusDistribution: [],
              activeLast24h: 0,
              activeLast7d: 0,
              activeLast30d: 0,
              twoFactorEnabledPct: 0,
              signups: [],
            }),
          ),
        );
    }

    return this.usersService.listUsers({ quiet: true }).pipe(
      map(users => {
        const isFiltered = Boolean(from ?? to);
        const filtered = isFiltered ? users.filter(u => this.isUserInRange(u, from, to)) : users;

        const total = filtered.length;
        const active = filtered.filter(
          u => (u.accountStatus ?? '').toUpperCase() === 'ACTIVE',
        ).length;

        const roleCounts = filtered.reduce<Record<string, number>>((acc, u) => {
          const role = u.role ?? 'OTHER';
          acc[role] = (acc[role] ?? 0) + 1;
          return acc;
        }, {});

        const statusCounts = filtered.reduce<Record<string, number>>((acc, u) => {
          const status = u.accountStatus ?? 'UNKNOWN';
          acc[status] = (acc[status] ?? 0) + 1;
          return acc;
        }, {});

        return {
          totalUsers: total,
          activeUsers: active,
          roleDistribution: Object.entries(roleCounts).map(([label, value]) => ({
            label,
            value,
          })),
          statusDistribution: Object.entries(statusCounts).map(([label, value]) => ({
            label,
            value,
          })),
          activeLast24h: active,
          activeLast7d: active,
          activeLast30d: active,
          twoFactorEnabledPct: 0,
          signups: [],
        };
      }),
    );
  }

  private isCourseInRange(c: CourseCatalogEntry, from?: string, to?: string): boolean {
    const start = extractIsoDate(c.startDate);
    const end = extractIsoDate(c.endDate);

    if (!start && !end) {
      return true;
    }
    if (from && end && end < from) {
      return false;
    }
    if (to && start && start > to) {
      return false;
    }
    if (from && !end && start && start < from && c.status === 'ARCHIVED') {
      return false;
    }
    return true;
  }

  private isUserInRange(u: AdminUser, from?: string, to?: string): boolean {
    const created = extractIsoDate(u.createdAt);
    if (!created) {
      return true;
    }
    if (from && created < from) {
      return false;
    }
    if (to && created > to) {
      return false;
    }
    return true;
  }
}
