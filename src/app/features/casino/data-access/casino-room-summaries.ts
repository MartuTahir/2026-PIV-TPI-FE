import { ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { catchError, forkJoin, map, of } from 'rxjs';

import { SpringPagedModel } from '../../../core/pagination';
import { isRoomOpenNow } from './casino-room-display';
import { CasinoRoom } from './casino.models';
import { CasinoService } from './casino.service';

/** Rooms read per course to count them: the backend page maximum, so `open` covers every room. */
export const ROOM_SUMMARY_PAGE_SIZE = 100;

export interface CourseRoomSummary {
  readonly total: number;
  /** Rooms open now; `null` when the course has more rooms than one read brings (not counted). */
  readonly open: number | null;
}

export function summarizeCourseRooms(page: SpringPagedModel<CasinoRoom>): CourseRoomSummary {
  const rooms = page.content ?? [];
  const total = page.page?.totalElements ?? rooms.length;
  // Counting only part of the rooms would show a wrong number next to the full total.
  const open = total > rooms.length ? null : rooms.filter(room => isRoomOpenNow(room)).length;
  return { total, open };
}

/**
 * Room counts of the given courses as one resource: `undefined` while they load, and a course
 * whose read failed maps to `null` so its card still navigates. Must run in an injection context.
 */
export function courseRoomSummaries(
  query: () => { readonly ids: readonly string[]; readonly staff: boolean } | undefined,
): ResourceRef<Record<string, CourseRoomSummary | null> | undefined> {
  const casino = inject(CasinoService);
  return rxResource({
    params: query,
    stream: ({ params }) =>
      forkJoin(
        Object.fromEntries(
          params.ids.map(id => [
            id,
            // error-toast-exempt: progressive room counts on the picker; a failure leaves the card without counts
            casino.listRooms(id, params.staff, ROOM_SUMMARY_PAGE_SIZE).pipe(
              map(summarizeCourseRooms),
              catchError(() => of(null)),
            ),
          ]),
        ),
      ),
  });
}
