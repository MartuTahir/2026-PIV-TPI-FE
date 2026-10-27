import { DestroyRef, Injectable, Injector, computed, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, map } from 'rxjs';

import {
  AdminCourseCatalogService,
  CourseCatalogEntry,
} from '../../../data-access/admin-course-catalog.service';
import { AdminUsersService } from '../../../data-access/admin-users.service';
import { AdminUser } from '../../../data-access/admin-users.model';
import {
  ADMIN_ACCOUNTING_SOURCE,
  AccountingMetricsData,
  CourseMetricsData,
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

  readonly courseCatalogState = computed(() => this.courseCatalog.state());

  /** Whether a real accounting source exists; without one the accounting tab is not offered. */
  readonly hasAccountingSource = this.accountingSource !== null;

  /**
   * The courses tab shows a failed course read itself, with a retry: while the screen is on
   * display the catalog raises no toast on top of it.
   *
   * @param destroyRef the screen's
   */
  explainCourseFailures(destroyRef: DestroyRef): void {
    this.courseCatalog.explainFailuresWhileOnDisplay(destroyRef);
  }

  /** Reads the courses again after a failure. */
  retryCourses(): void {
    this.courseCatalog.reload();
  }

  getCourseMetrics(from?: string, to?: string): Observable<CourseMetricsData> {
    this.courseCatalog.ensureLoaded();
    return toObservable(this.courseCatalog.entries, { injector: this.injector }).pipe(
      map(courses => {
        const filtered =
          from || to ? courses.filter(c => this.isCourseInRange(c, from, to)) : courses;

        const total = filtered.length;
        const active = filtered.filter(c => c.status === 'ACTIVE').length;
        const planned = filtered.filter(c => c.status === 'DRAFT').length;
        const finished = filtered.filter(c => c.status === 'ARCHIVED').length;

        return {
          totalCourses: total,
          activeCourses: active,
          plannedCourses: planned,
          finishedCourses: finished,
          statusDistribution: [
            { label: 'ACTIVE', value: active },
            { label: 'DRAFT', value: planned },
            { label: 'ARCHIVED', value: finished },
          ],
        };
      }),
    );
  }

  getUserMetrics(from?: string, to?: string): Observable<UserMetricsData> {
    return this.usersService.listUsers({ quiet: true }).pipe(
      map(users => {
        const filtered = from || to ? users.filter(u => this.isUserInRange(u, from, to)) : users;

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
          roleDistribution: Object.entries(roleCounts).map(([label, value]) => ({ label, value })),
          statusDistribution: Object.entries(statusCounts).map(([label, value]) => ({
            label,
            value,
          })),
        };
      }),
    );
  }

  /** Without a source it emits nothing: there is no data, and no tab asks for it. */
  getAccountingMetrics(from?: string, to?: string): Observable<AccountingMetricsData> {
    return this.accountingSource ? this.accountingSource.getAccountingData(from, to) : EMPTY;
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
