import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import {
  EMPTY,
  Observable,
  catchError,
  concat,
  exhaustMap,
  filter,
  map,
  merge,
  of,
  take,
  timer,
} from 'rxjs';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { CourseEnrollmentsApiService } from '../../accounting/data-access/course-http/course-enrollments-api.service';

/** How a wait for the student's enrollment ended. */
export type EnrollmentWaitOutcome = 'enrolled' | 'timeout';

/** Tuning of {@link EnrollmentWaitService.waitForEnrollment}; both values are in milliseconds. */
export interface EnrollmentWaitOptions {
  intervalMs?: number;
  timeoutMs?: number;
}

/** Pause between two polls of `GET /course/enrollments/me`. */
export const ENROLLMENT_WAIT_INTERVAL_MS = 1500;

/** How long to keep polling before giving up. */
export const ENROLLMENT_WAIT_TIMEOUT_MS = 20_000;

/**
 * Waits for Course to register the enrollment that a redeemed invitation triggers.
 * The enrollment is asynchronous (users outbox -> Kafka -> course), so the first reads
 * right after `redeem` can legitimately come back empty.
 */
@Injectable({ providedIn: 'root' })
export class EnrollmentWaitService {
  private readonly enrollmentsApi = inject(CourseEnrollmentsApiService);

  /**
   * Polls the student's enrollments until at least one shows up.
   * Emits exactly one outcome and completes; unsubscribing stops the polling.
   */
  waitForEnrollment(options: EnrollmentWaitOptions = {}): Observable<EnrollmentWaitOutcome> {
    const intervalMs = options.intervalMs ?? ENROLLMENT_WAIT_INTERVAL_MS;
    const timeoutMs = options.timeoutMs ?? ENROLLMENT_WAIT_TIMEOUT_MS;

    const poll$ = concat(of(undefined), timer(intervalMs, intervalMs)).pipe(
      exhaustMap(() =>
        this.enrollmentsApi
          .getMyEnrollments(new HttpContext().set(SKIP_ERROR_TOAST, true))
          .pipe(catchError(() => EMPTY)),
      ),
      filter(enrollments => enrollments.length > 0),
      map((): EnrollmentWaitOutcome => 'enrolled'),
    );
    const timeout$ = timer(timeoutMs).pipe(map((): EnrollmentWaitOutcome => 'timeout'));

    return merge(poll$, timeout$).pipe(take(1));
  }
}
