import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import {
  EMPTY,
  Observable,
  catchError,
  concat,
  exhaustMap,
  of,
  switchMap,
  takeWhile,
  throwError,
  timer,
} from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { SpringPagedModel } from '../../../core/pagination';
import { CasinoSession, isPendingSessionStatus } from './casino-play.models';

/** Every casino screen shows its own failure, so requests suppress the global error toast. */
const QUIET = (): { context: HttpContext } => ({
  context: new HttpContext().set(SKIP_ERROR_TOAST, true),
});

const DEFAULT_POLL_INTERVAL_MS = 1000;
const DEFAULT_SETTLE_TIMEOUT_MS = 60_000;

export interface WaitUntilSettledOptions {
  readonly pollIntervalMs?: number;
  readonly timeoutMs?: number;
}

/**
 * Student casino sessions: opening a buy-in, listing own sessions, reading one, cashing out, and
 * polling while Accounting confirms the hold, debit or payout.
 */
@Injectable({ providedIn: 'root' })
export class CasinoSessionService {
  private readonly http = inject(HttpGenericService);

  /** Opens a new session in a room with the chosen buy-in (`202 Accepted`, `PENDING_HOLD`). */
  open(courseId: string, roomId: number | string, buyIn: number): Observable<CasinoSession> {
    return this.http.post(
      `${API.marketCasino(courseId)}/rooms/${encodeURIComponent(String(roomId))}/sessions`,
      { buyIn },
      QUIET(),
    );
  }

  /** Reactive resource for one student session; stays idle while either id is missing. */
  session(
    courseId: () => string | undefined,
    sessionId: () => number | string | undefined,
  ): HttpResourceRef<CasinoSession | undefined> {
    return this.http.resource<CasinoSession>(() => {
      const course = courseId();
      const id = sessionId();
      return course && id !== undefined
        ? {
            url: `${API.marketCasino(course)}/sessions/${encodeURIComponent(String(id))}`,
            ...QUIET(),
          }
        : undefined;
    });
  }

  /** Reactive resource for the student's own sessions in a course, newest first. */
  mine(
    courseId: () => string | undefined,
    page?: () => number,
    size?: () => number,
  ): HttpResourceRef<SpringPagedModel<CasinoSession> | undefined> {
    return this.http.resource<SpringPagedModel<CasinoSession>>(() => {
      const course = courseId();
      if (!course) return undefined;
      const query = page || size ? `?page=${page ? page() : 0}&size=${size ? size() : 20}` : '';
      return {
        url: `${API.marketCasino(course)}/sessions${query}`,
        ...QUIET(),
      };
    });
  }

  /** Requests cash-out of an open session (`PAYOUT_PENDING` or `CLOSED`). */
  cashOut(courseId: string, sessionId: number | string): Observable<CasinoSession> {
    return this.http.post(
      `${API.marketCasino(courseId)}/sessions/${encodeURIComponent(String(sessionId))}/cash-out`,
      null,
      QUIET(),
    );
  }

  /**
   * Polls a session roughly every second while its status is `PENDING_HOLD`, `PENDING_DEBIT` or
   * `PAYOUT_PENDING`, completing once it reaches any settled status. Stops on unsubscribe and
   * errors after ~60 seconds if Accounting has not answered.
   */
  waitUntilSettled(
    courseId: string,
    sessionId: number | string,
    options: WaitUntilSettledOptions = {},
  ): Observable<CasinoSession> {
    const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    const timeoutMs = options.timeoutMs ?? DEFAULT_SETTLE_TIMEOUT_MS;
    const startedAt = Date.now();
    const url = `${API.marketCasino(courseId)}/sessions/${encodeURIComponent(String(sessionId))}`;

    return concat(of(0), timer(pollIntervalMs, pollIntervalMs)).pipe(
      // A failed poll (502, network blip) just skips this tick until the deadline.
      exhaustMap(() =>
        this.http
          .get<CasinoSession>(url, QUIET())
          .pipe(
            catchError((failure: unknown) =>
              Date.now() - startedAt < timeoutMs ? EMPTY : throwError(() => failure),
            ),
          ),
      ),
      switchMap(session => {
        if (isPendingSessionStatus(session.status) && Date.now() - startedAt >= timeoutMs) {
          return throwError(() => new Error('CASINO_SESSION_SETTLE_TIMEOUT'));
        }
        return of(session);
      }),
      takeWhile(session => isPendingSessionStatus(session.status), true),
    );
  }
}
