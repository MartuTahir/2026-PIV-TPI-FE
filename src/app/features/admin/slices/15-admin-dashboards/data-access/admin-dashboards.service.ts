import { Injectable, Injector, computed, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Observable, map } from 'rxjs';

import { AdminCourseCatalogService } from '../../../data-access/admin-course-catalog.service';
import { AdminUsersService } from '../../../data-access/admin-users.service';
import {
  ADMIN_ACCOUNTING_SOURCE,
  AccountingMetricsData,
  CourseMetricsData,
  UserMetricsData,
} from './admin-dashboards.models';

@Injectable({ providedIn: 'root' })
export class AdminDashboardsService {
  private readonly courseCatalog = inject(AdminCourseCatalogService);
  private readonly usersService = inject(AdminUsersService);
  private readonly accountingSource = inject(ADMIN_ACCOUNTING_SOURCE);
  private readonly injector = inject(Injector);

  readonly courseCatalogState = computed(() => this.courseCatalog.state());

  getCourseMetrics(): Observable<CourseMetricsData> {
    this.courseCatalog.ensureLoaded();
    return toObservable(this.courseCatalog.entries, { injector: this.injector }).pipe(
      map(courses => {
        const total = courses.length;
        const active = courses.filter(c => (c.status as string) === 'ACTIVE').length;
        const planned = courses.filter(c => (c.status as string) === 'DRAFT').length;
        const finished = courses.filter(c => (c.status as string) === 'ARCHIVED').length;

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

  getUserMetrics(): Observable<UserMetricsData> {
    return this.usersService.listUsers({ quiet: true }).pipe(
      map(users => {
        const total = users.length;
        const active = users.filter(u => (u.accountStatus ?? '').toUpperCase() === 'ACTIVE').length;

        const roleCounts = users.reduce<Record<string, number>>((acc, u) => {
          const role = u.role ?? 'OTHER';
          acc[role] = (acc[role] ?? 0) + 1;
          return acc;
        }, {});

        const statusCounts = users.reduce<Record<string, number>>((acc, u) => {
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

  getAccountingMetrics(): Observable<AccountingMetricsData> {
    return this.accountingSource.getAccountingData();
  }
}
