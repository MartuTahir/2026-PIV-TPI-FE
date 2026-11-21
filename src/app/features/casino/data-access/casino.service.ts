import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { httpStatusOf } from '../../../core/models/problem-details.model';
import { SpringPagedModel } from '../../../core/pagination';
import { extractMarketSlug } from '../../marketplace/data-access/market-api-error';
import {
  CasinoBalanceGranularity,
  CasinoBalancePoint,
  CasinoBank,
  CasinoBankConfig,
  CasinoDateRange,
  CasinoGame,
  CasinoLive,
  CasinoRoom,
  CasinoRoomCreate,
  CasinoRoomFilter,
  CasinoRoomTemplate,
  CasinoRoomUpdate,
  CasinoSummary,
} from './casino.models';

/** Every screen tells its own failure, so no request of the casino raises the global toast. */
const QUIET = (): { context: HttpContext } => ({
  context: new HttpContext().set(SKIP_ERROR_TOAST, true),
});

/** Why a casino read failed, as far as the screens tell them apart. */
export type CasinoErrorKind = 'forbidden' | 'notFound' | 'disabled' | 'generic';

export function casinoErrorKind(error: unknown): CasinoErrorKind {
  // The course turned its game room off: a 403 too, but not a denied course.
  if (extractMarketSlug(error) === 'casino-disabled-for-course') return 'disabled';
  const status = httpStatusOf(error);
  if (status === 403) return 'forbidden';
  return status === 404 ? 'notFound' : 'generic';
}

/** `GET .../manage/bank` answers 409 `casino-bank-not-configured` until the teacher sets the bank up. */
export function isBankNotConfigured(error: unknown): boolean {
  return httpStatusOf(error) === 409;
}

/**
 * Casino queries and staff commands of one course. `staff` picks the teacher routes (`/casino/manage`, every
 * room in any status) or the student ones (`/casino`, published rooms): the backend answers 403 to
 * the other role. Every screen shows its own error, so the requests carry no global toast.
 */
@Injectable({ providedIn: 'root' })
export class CasinoService {
  private readonly http = inject(HttpGenericService);

  rooms(
    courseId: () => string | undefined,
    staff: () => boolean,
    page: () => number,
    size: () => number,
    filter: () => CasinoRoomFilter = () => ({}),
  ): HttpResourceRef<SpringPagedModel<CasinoRoom> | undefined> {
    return this.read(() => {
      const id = courseId();
      if (!id) return undefined;
      const staffView = staff();
      const query = new URLSearchParams({ page: `${page()}`, size: `${size()}` });
      // Only the staff route filters; the student one would ignore the parameters anyway.
      if (staffView) {
        const { search, game, status } = filter();
        if (search) query.set('search', search);
        if (game) query.set('game', game);
        if (status) query.set('status', status);
      }
      return `${roomsUrl(id, staffView)}?${query.toString()}`;
    });
  }

  /** Students playing in the whole course right now, for the staff. */
  live(courseId: () => string | undefined): HttpResourceRef<CasinoLive | undefined> {
    return this.read(() => {
      const id = courseId();
      return id && `${API.marketCasino(id)}/manage/live`;
    });
  }

  /** One-shot paged list of rooms for progressive counts on the course picker. */
  listRooms(courseId: string, staff: boolean, size = 50): Observable<SpringPagedModel<CasinoRoom>> {
    return this.http.get(`${roomsUrl(courseId, staff)}?page=0&size=${size}`, QUIET());
  }

  room(
    courseId: () => string | undefined,
    roomId: () => string | undefined,
    staff: () => boolean,
  ): HttpResourceRef<CasinoRoom | undefined> {
    return this.read(() => {
      const id = courseId();
      const room = roomId();
      return id && room && `${roomsUrl(id, staff())}/${encodeURIComponent(room)}`;
    });
  }

  /** Staff only: idle while `courseId` answers undefined. */
  bank(courseId: () => string | undefined): HttpResourceRef<CasinoBank | undefined> {
    return this.read(() => {
      const id = courseId();
      return id && `${API.marketCasino(id)}/manage/bank`;
    });
  }

  /** Staff only: idle while `courseId` answers undefined. */
  /** Totals of a period; without days, since the casino of the course opened. */
  summary(
    courseId: () => string | undefined,
    range: () => CasinoDateRange = () => ({}),
  ): HttpResourceRef<CasinoSummary | undefined> {
    return this.read(() => {
      const id = courseId();
      return id && `${API.marketCasino(id)}/manage/summary${dateQuery(range())}`;
    });
  }

  /**
   * The balance of the bank at the close of each hour (`HOUR`, a single day) or day (`DAY`) of a
   * period; without days, every day since the first movement.
   */
  balanceHistory(
    courseId: () => string | undefined,
    range: () => CasinoDateRange,
    granularity: () => CasinoBalanceGranularity,
  ): HttpResourceRef<CasinoBalancePoint[] | undefined> {
    return this.read(() => {
      const id = courseId();
      if (!id) return undefined;
      const query = dateQuery(range(), { granularity: granularity() });
      return `${API.marketCasino(id)}/manage/bank/balance-history${query}`;
    });
  }

  /** Staff only: the EASY, MEDIUM and HARD base values of a game; idle without a course or game. */
  templates(
    courseId: () => string | undefined,
    game: () => CasinoGame | undefined,
  ): HttpResourceRef<CasinoRoomTemplate[] | undefined> {
    return this.read(() => {
      const id = courseId();
      const picked = game();
      return id && picked && `${API.marketCasino(id)}/manage/templates?game=${picked}`;
    });
  }

  /** Creates the room as a draft. */
  createRoom(courseId: string, room: CasinoRoomCreate): Observable<CasinoRoom> {
    return this.http.post(roomsUrl(courseId, true), room, QUIET());
  }

  /** Complete replacement; a stale `version` answers 409 `casino-version-conflict`. */
  updateRoom(courseId: string, roomId: number, room: CasinoRoomUpdate): Observable<CasinoRoom> {
    return this.http.put(`${roomsUrl(courseId, true)}/${roomId}`, room, QUIET());
  }

  publishRoom(courseId: string, roomId: number): Observable<CasinoRoom> {
    return this.http.post(`${roomsUrl(courseId, true)}/${roomId}/publish`, null, QUIET());
  }

  pauseRoom(courseId: string, roomId: number): Observable<CasinoRoom> {
    return this.http.post(`${roomsUrl(courseId, true)}/${roomId}/pause`, null, QUIET());
  }

  /** Logical delete of a draft or paused room. */
  deleteRoom(courseId: string, roomId: number): Observable<void> {
    return this.http.delete(`${roomsUrl(courseId, true)}/${roomId}`, QUIET());
  }

  /** Creates or replaces the bank and the caps per student. */
  configureBank(courseId: string, config: CasinoBankConfig): Observable<CasinoBank> {
    return this.http.put(`${API.marketCasino(courseId)}/manage/bank`, config, QUIET());
  }

  /** Adds coins to the bank balance by hand. */
  topUpBank(courseId: string, amount: number): Observable<CasinoBank> {
    return this.http.post(`${API.marketCasino(courseId)}/manage/bank/top-ups`, { amount }, QUIET());
  }

  private read<T>(url: () => string | undefined): HttpResourceRef<T | undefined> {
    return this.http.resource<T>(() => {
      const target = url();
      return target ? { url: target, ...QUIET() } : undefined;
    });
  }
}

/** `?from=…&to=…` plus any other parameter, or nothing when there is none. */
function dateQuery(range: CasinoDateRange, extra: Record<string, string> = {}): string {
  const query = new URLSearchParams();
  if (range.from) query.set('from', range.from);
  if (range.to) query.set('to', range.to);
  for (const [key, value] of Object.entries(extra)) query.set(key, value);
  const text = query.toString();
  return text ? `?${text}` : '';
}

function roomsUrl(courseId: string, staff: boolean): string {
  return `${API.marketCasino(courseId)}${staff ? '/manage' : ''}/rooms`;
}
