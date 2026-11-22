import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { EVENT_SOURCE_FACTORY } from '../../marketplace/data-access/order-status-stream.service';
import { BlackjackAction, BlackjackTable } from './casino-play.models';
import { casinoTableStream } from './casino-table-stream';

/** Every casino screen shows its own failure, so requests suppress the global error toast. */
const QUIET = (): { context: HttpContext } => ({
  context: new HttpContext().set(SKIP_ERROR_TOAST, true),
});

/** Multiplayer blackjack table operations and live SSE stream. */
@Injectable({ providedIn: 'root' })
export class CasinoBlackjackService {
  private readonly http = inject(HttpGenericService);
  private readonly eventSourceFactory = inject(EVENT_SOURCE_FACTORY);

  /** Seats an active blackjack session at an open table of its room (or opens a new one). */
  sit(courseId: string, sessionId: number | string): Observable<BlackjackTable> {
    return this.http.post(
      `${API.marketCasino(courseId)}/sessions/${encodeURIComponent(String(sessionId))}/blackjack/seat`,
      null,
      QUIET(),
    );
  }

  /** Leaves the seat; if a hand is in play, stands it and marks the seat `leaving`. */
  leave(courseId: string, sessionId: number | string): Observable<BlackjackTable> {
    return this.http.delete(
      `${API.marketCasino(courseId)}/sessions/${encodeURIComponent(String(sessionId))}/blackjack/seat`,
      QUIET(),
    );
  }

  /** Reads the current public state of a blackjack table. */
  table(courseId: string, tableId: number | string): Observable<BlackjackTable> {
    return this.http.get(
      `${API.marketCasino(courseId)}/tables/${encodeURIComponent(String(tableId))}`,
      QUIET(),
    );
  }

  /** Places the bet for the next blackjack round. */
  bet(courseId: string, sessionId: number | string, amount: number): Observable<BlackjackTable> {
    return this.http.post(
      `${API.marketCasino(courseId)}/sessions/${encodeURIComponent(String(sessionId))}/blackjack/bets`,
      { amount },
      QUIET(),
    );
  }

  /** Takes a turn action with optimistic lock `version`. */
  act(
    courseId: string,
    sessionId: number | string,
    action: BlackjackAction,
    version: number,
  ): Observable<BlackjackTable> {
    return this.http.post(
      `${API.marketCasino(courseId)}/sessions/${encodeURIComponent(String(sessionId))}/blackjack/actions`,
      { action, version },
      QUIET(),
    );
  }

  /** Opens the SSE stream for live blackjack table snapshots. */
  stream(courseId: string, tableId: number | string): Observable<BlackjackTable> {
    return casinoTableStream<BlackjackTable>(
      `${API.marketCasino(courseId)}/tables/${encodeURIComponent(String(tableId))}/stream`,
      {
        eventSourceFactory: this.eventSourceFactory,
        isClosed: table => table.seats.length === 0,
      },
    );
  }
}
