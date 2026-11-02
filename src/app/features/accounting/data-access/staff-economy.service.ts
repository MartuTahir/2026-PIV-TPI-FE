import { HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Observable, catchError, forkJoin, map, of } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../core/http';
import {
  COHORT_PARTICIPANTS_ENDPOINT,
  CohortParticipantPageResponse,
  getParticipantDisplayName,
} from '../../courses/data-access/cohort-participant.models';
import type { BackendHistoryPage } from './accounting-http/backend-accounting.dto';
import { readAllPages } from './read-all-pages';
import {
  BackendSale,
  BackendStaffMovement,
  EconomyWindow,
  MOVEMENT_FILTERS,
  MovementFilter,
  PurchaseLookup,
  StaffEconomySummary,
  StaffStudent,
  withoutIds,
} from './staff-economy';

const ROSTER_PAGE_SIZE = 100;
const SALES_PAGE_SIZE = 100;

/** What the movements table is asking for. */
export interface StaffMovementsQuery {
  courseId: string;
  window: EconomyWindow;
  filter: MovementFilter;
  /** Students found by the search; unset does not filter. */
  studentIds?: readonly string[];
  page: number;
  size: number;
}

/** Page of Mercado's sales: its counters sit under `page`. */
interface SalesPage {
  content: BackendSale[];
  page?: { totalPages: number };
}

const economy = (courseId: string): string =>
  `/accounting/courses/${encodeURIComponent(courseId)}/economy`;

/**
 * Reads of the staff economy screen. Every call skips the global toast: the screen explains a
 * failure in place, or does without what failed (the item of a purchase).
 */
@Injectable({ providedIn: 'root' })
export class StaffEconomyService {
  private readonly http = inject(HttpGenericService);

  /** Movements of the course, newest first, one server page at a time. */
  movementsResource(
    query: () => StaffMovementsQuery | undefined,
  ): HttpResourceRef<BackendHistoryPage<BackendStaffMovement> | undefined> {
    return this.http.resource<BackendHistoryPage<BackendStaffMovement>>(() => {
      const q = query();
      if (!q) return undefined;
      return {
        url: `${economy(q.courseId)}/movements`,
        params: {
          page: q.page,
          size: q.size,
          ...q.window,
          ...MOVEMENT_FILTERS[q.filter],
          ...(q.studentIds ? { student_id: q.studentIds } : {}),
        },
        context: skipErrorToast(),
      };
    });
  }

  /** Figures of the course in a window; the items are of today, whatever the window. */
  summaryResource(
    query: () => { courseId: string; window: EconomyWindow } | undefined,
  ): HttpResourceRef<StaffEconomySummary | undefined> {
    return this.http.resource<StaffEconomySummary>(() => {
      const q = query();
      return q
        ? {
            url: `${economy(q.courseId)}/summary`,
            params: { ...q.window },
            context: skipErrorToast(),
          }
        : undefined;
    });
  }

  /** Sales of the store since it opened: without a period, Mercado sums the whole course. */
  storeSalesResource(
    courseId: () => string | undefined,
  ): HttpResourceRef<{ totalCoinsSpent: number } | undefined> {
    return this.http.resource<{ totalCoinsSpent: number }>(() => {
      const id = courseId();
      return id
        ? {
            url: `/market/courses/${encodeURIComponent(id)}/sales/summary`,
            context: skipErrorToast(),
          }
        : undefined;
    });
  }

  /** Students of the course, to name each row and to search them. */
  rosterResource(courseId: () => string | undefined): ResourceRef<StaffStudent[] | undefined> {
    return rxResource({
      params: courseId,
      stream: ({ params: id }) => {
        const url = COHORT_PARTICIPANTS_ENDPOINT.replace('{cohortId}', encodeURIComponent(id));
        return readAllPages(
          page =>
            this.http.get<CohortParticipantPageResponse>(url, {
              params: { role: 'STUDENT', page, size: ROSTER_PAGE_SIZE },
              context: skipErrorToast(),
            }),
          student => student.userId,
          first => first.totalPages,
          (first, content) => ({ ...first, content }),
        ).pipe(
          map(({ content }) =>
            content.map(student => ({
              userId: student.userId,
              name: withoutIds(getParticipantDisplayName(student)),
              studentNumber: withoutIds(student.studentNumber),
            })),
          ),
        );
      },
    });
  }

  /**
   * What each direct purchase bought, by order reference in lower case. A student whose sales
   * could not be read is left out: those rows keep the plain title, with no error to act on.
   */
  purchases(
    courseId: string,
    lookups: readonly PurchaseLookup[],
  ): Observable<ReadonlyMap<string, BackendSale>> {
    if (!lookups.length) return of(new Map<string, BackendSale>());
    const url = `/market/courses/${encodeURIComponent(courseId)}/sales/history`;
    return forkJoin(
      lookups.map(({ studentId, from, to }) =>
        readAllPages(
          page =>
            this.http.get<SalesPage>(url, {
              params: { student_id: studentId, from, to, page, size: SALES_PAGE_SIZE },
              context: skipErrorToast(),
            }),
          sale => sale.orderRef ?? '',
          first => first.page?.totalPages,
          (first, content) => ({ ...first, content }),
        ).pipe(
          map(page => page.content),
          catchError(() => of<BackendSale[]>([])),
        ),
      ),
    ).pipe(
      map(
        pages =>
          new Map(
            pages
              .flat()
              .flatMap(sale =>
                sale.orderRef
                  ? [
                      [
                        sale.orderRef.toLowerCase(),
                        { ...sale, itemName: withoutIds(sale.itemName) },
                      ] as const,
                    ]
                  : [],
              ),
          ),
      ),
    );
  }
}
