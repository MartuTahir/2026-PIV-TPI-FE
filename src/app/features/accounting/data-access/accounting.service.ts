import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, resource } from '@angular/core';

import { Observable, catchError, firstValueFrom, forkJoin, map, of } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { LoggerService } from '../../../core/logger/logger.service';
import { AccountingApiService } from './accounting-http/accounting-api.service';
import { CourseBalance, UserAccounting } from './accounting.models';
import { levelFromXp } from './level-curve';
import { RoadmapProgressApiService } from './roadmap-http/roadmap-progress-api.service';
import {
  BackendCourseEnrollment,
  CourseEnrollmentsApiService,
} from './course-http/course-enrollments-api.service';

/**
 * Balances of the signed-in student across all of their courses, shared with Mercado
 * (`courseBalance`). The economy page reads one course at a time through
 * `CourseAccountingService` instead.
 *
 * The courses come from Course (`/enrollments/me`) and each balance from Accounting `/me`.
 * Nothing is ever invented: when Course fails the resource is in error, and a course whose
 * account cannot be read is left out, so its balance reads as unavailable. Idle while
 * nobody is signed in; fetched again when the signed-in user changes.
 *
 * ponytail: one `resource` over N `/me` calls, since a single `httpResource` cannot span
 * them; every reader works with one course, so they could use `myAccountResource` instead.
 */
@Injectable({ providedIn: 'root' })
export class AccountingService {
  private readonly api = inject(AccountingApiService);
  private readonly enrollments = inject(CourseEnrollmentsApiService);
  private readonly auth = inject(AuthService);
  private readonly logger = inject(LoggerService);
  private readonly roadmap = inject(RoadmapProgressApiService);

  /** Balances of the current user across all of their courses. */
  readonly userAccounting = resource<UserAccounting, string | undefined>({
    params: () => {
      const user = this.auth.currentUser();
      return user && (user.role ?? '').toLowerCase() === 'student' ? user.id : undefined;
    },
    loader: ({ params }) => this.loadUserAccounting(params),
  });

  private async loadUserAccounting(userId: string): Promise<UserAccounting> {
    const enrollments = await firstValueFrom(this.enrollments.getMyEnrollments());
    if (enrollments.length === 0) {
      return { userId, courses: [] };
    }
    const balances = await firstValueFrom(
      forkJoin(enrollments.map(enrollment => this.loadBalance(enrollment, userId))),
    );
    return { userId, courses: balances.filter(b => b !== null) };
  }

  /** Balance of one enrolled course; `null`, leaving the course out, when it fails. */
  private loadBalance(
    enrollment: BackendCourseEnrollment,
    userId?: string,
  ): Observable<CourseBalance | null> {
    const courseId = enrollment.cohortId;
    const account$ = this.api.getMyAccount(courseId);
    const xp$ = userId
      ? this.roadmap.getCourseXp(courseId, userId).pipe(catchError(() => of(null)))
      : of(null);

    return forkJoin({ account: account$, xp: xp$ }).pipe(
      map(({ account, xp }) => {
        const metrics = xp !== null && xp !== undefined ? levelFromXp(xp) : undefined;
        return {
          courseId,
          courseName: enrollment.courseBaseName,
          coins: account.availableBalance,
          lives: account.currentLives,
          maxLives: account.maxLives,
          xp,
          ...(metrics
            ? { level: metrics.level, currentXp: metrics.currentXp, levelXp: metrics.levelXp }
            : {}),
        };
      }),
      catchError((error: unknown) => {
        const status = error instanceof HttpErrorResponse ? error.status : undefined;
        this.logger.warn('Accounting account unavailable, course left out', { courseId, status });
        return of(null);
      }),
    );
  }
}
