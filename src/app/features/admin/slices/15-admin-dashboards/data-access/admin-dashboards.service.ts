import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';

import { AdminCourseCatalogService } from '../../../data-access/admin-course-catalog.service';
import { AdminUsersService } from '../../../data-access/admin-users.service';
import { AccountingService } from '../../../../accounting/data-access/accounting.service';
import {
  AccountingMetricsData,
  CourseMetricsData,
  UserMetricsData,
} from './admin-dashboards.models';

@Injectable({ providedIn: 'root' })
export class AdminDashboardsService {
  private readonly courseCatalog = inject(AdminCourseCatalogService);
  private readonly usersService = inject(AdminUsersService);
  private readonly accountingService = inject(AccountingService);

  getCourseMetrics(): Observable<CourseMetricsData> {
    this.courseCatalog.ensureLoaded();
    const courses = this.courseCatalog.entries();
    const total = courses.length;
    const active = courses.filter(c => (c.status ?? '').toUpperCase() === 'ACTIVE').length;
    const planned = courses.filter(c => (c.status ?? '').toUpperCase() === 'PLANNED').length;
    const finished = courses.filter(c => (c.status ?? '').toUpperCase() === 'FINISHED').length;

    return of({
      totalCourses: total,
      activeCourses: active,
      plannedCourses: planned,
      finishedCourses: finished,
      statusDistribution: [
        { label: 'Activos', value: active },
        { label: 'Planificados', value: planned },
        { label: 'Finalizados', value: finished },
      ],
    });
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
      catchError(() =>
        of({
          totalUsers: 0,
          activeUsers: 0,
          roleDistribution: [],
          statusDistribution: [],
        }),
      ),
    );
  }

  getAccountingMetrics(): Observable<AccountingMetricsData> {
    const userAcc = this.accountingService.userAccounting.value();
    const courses = userAcc?.courses ?? [];
    const totalCoins = courses.reduce((sum, c) => sum + (c.coins ?? 0), 0);
    const totalLives = courses.reduce((sum, c) => sum + (c.lives ?? 0), 0);

    return of({
      totalCoins,
      totalLives,
      courseBalances: courses.map(c => ({
        courseId: c.courseId,
        courseName: c.courseName,
        coins: c.coins,
        lives: c.lives,
      })),
    });
  }

  loadAllMetrics(): Observable<{
    readonly courses: CourseMetricsData;
    readonly users: UserMetricsData;
    readonly accounting: AccountingMetricsData;
  }> {
    return forkJoin({
      courses: this.getCourseMetrics(),
      users: this.getUserMetrics(),
      accounting: this.getAccountingMetrics(),
    });
  }
}
