import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { EVENT_SOURCE_FACTORY } from '../../marketplace/data-access/order-status-stream.service';
import { TrucoActionRequest, TrucoSitOptions, TrucoTable } from './casino-play.models';
import { casinoTableStream } from './casino-table-stream';

/** Every casino screen shows its own failure, so requests suppress the global error toast. */
const QUIET = (): { context: HttpContext } => ({
  context: new HttpContext().set(SKIP_ERROR_TOAST, true),
});

/** Multiplayer truco table operations and per-player live SSE stream. */
@Injectable({ providedIn: 'root' })
export class CasinoTrucoService {
  private readonly http = inject(HttpGenericService);
  private readonly eventSourceFactory = inject(EVENT_SOURCE_FACTORY);

  /** Seats an active truco session at a matching table, by invite code or open waiting table. */
  sit(
    courseId: string,
    sessionId: number | string,
    options?: TrucoSitOptions,
  ): Observable<TrucoTable> {
    const body: Record<string, unknown> = {};
    const inviteCode = options?.inviteCode?.trim();
    if (inviteCode) body['inviteCode'] = inviteCode;
    if (options?.team !== undefined) body['team'] = options.team;

    return this.http.post(
      `${API.marketCasino(courseId)}/sessions/${encodeURIComponent(String(sessionId))}/truco/seat`,
      Object.keys(body).length > 0 ? body : null,
      QUIET(),
    );
  }

  /** Leaves a truco seat while the table is still waiting for players. */
  leave(courseId: string, sessionId: number | string): Observable<TrucoTable> {
    return this.http.delete(
      `${API.marketCasino(courseId)}/sessions/${encodeURIComponent(String(sessionId))}/truco/seat`,
      QUIET(),
    );
  }

  /** Reads the student's per-player view of their seated truco table. */
  table(courseId: string, sessionId: number | string): Observable<TrucoTable> {
    return this.http.get(
      `${API.marketCasino(courseId)}/sessions/${encodeURIComponent(String(sessionId))}/truco/table`,
      QUIET(),
    );
  }

  /** Plays a card, makes a call, or responds to a pending call with optimistic lock `version`. */
  act(
    courseId: string,
    sessionId: number | string,
    request: TrucoActionRequest,
  ): Observable<TrucoTable> {
    const body =
      request.card !== undefined
        ? { action: request.action, card: request.card, version: request.version }
        : { action: request.action, version: request.version };
    return this.http.post(
      `${API.marketCasino(courseId)}/sessions/${encodeURIComponent(String(sessionId))}/truco/actions`,
      body,
      QUIET(),
    );
  }

  /** Abandons an active match; the caller's team loses and the pot is settled. */
  abandon(courseId: string, sessionId: number | string): Observable<TrucoTable> {
    return this.http.post(
      `${API.marketCasino(courseId)}/sessions/${encodeURIComponent(String(sessionId))}/truco/abandon`,
      null,
      QUIET(),
    );
  }

  /** Opens the per-player SSE stream for live truco table updates. */
  stream(courseId: string, sessionId: number | string): Observable<TrucoTable> {
    return casinoTableStream<TrucoTable>(
      `${API.marketCasino(courseId)}/sessions/${encodeURIComponent(String(sessionId))}/truco/stream`,
      {
        eventSourceFactory: this.eventSourceFactory,
        isClosed: table => table.seats.length === 0 || table.match?.finished === true,
      },
    );
  }
}
