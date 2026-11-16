import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { httpStatusOf } from '../../../core/models/problem-details.model';
import { SpringPagedModel } from '../../../core/pagination';
import { CasinoBank, CasinoRoom, CasinoSummary } from './casino.models';

/** Why a casino read failed, as far as the screens tell them apart. */
export type CasinoErrorKind = 'forbidden' | 'notFound' | 'generic';

export function casinoErrorKind(error: unknown): CasinoErrorKind {
  const status = httpStatusOf(error);
  if (status === 403) return 'forbidden';
  return status === 404 ? 'notFound' : 'generic';
}

/** `GET .../manage/bank` answers 409 `casino-bank-not-configured` until the teacher sets the bank up. */
export function isBankNotConfigured(error: unknown): boolean {
  return httpStatusOf(error) === 409;
}

/**
 * Read-only casino queries of one course. `staff` picks the teacher routes (`/casino/manage`, every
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
  ): HttpResourceRef<SpringPagedModel<CasinoRoom> | undefined> {
    return this.read(() => {
      const id = courseId();
      return id && `${roomsUrl(id, staff())}?page=${page()}&size=${size()}`;
    });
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
  summary(courseId: () => string | undefined): HttpResourceRef<CasinoSummary | undefined> {
    return this.read(() => {
      const id = courseId();
      return id && `${API.marketCasino(id)}/manage/summary`;
    });
  }

  private read<T>(url: () => string | undefined): HttpResourceRef<T | undefined> {
    return this.http.resource<T>(() => {
      const target = url();
      return target
        ? { url: target, context: new HttpContext().set(SKIP_ERROR_TOAST, true) }
        : undefined;
    });
  }
}

function roomsUrl(courseId: string, staff: boolean): string {
  return `${API.marketCasino(courseId)}${staff ? '/manage' : ''}/rooms`;
}
