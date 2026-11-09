import { HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Observable, forkJoin, map } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../core/http';
import {
  COHORT_PARTICIPANTS_ENDPOINT,
  CohortParticipantPageResponse,
  getParticipantDisplayName,
} from '../../courses/data-access/cohort-participant.models';
import { ACCOUNTING_ENDPOINTS } from './accounting-http/accounting-endpoints';
import type { BackendHistoryPage } from './accounting-http/backend-accounting.dto';
import {
  COURSE_BALANCES_PAGE_SIZE,
  type CoinGrantPolicy,
  type CoinGrantRequest,
  type CoinGrantResponse,
  type CourseBalance,
  type DraftAccounts,
} from './coin-adjustment';
import { readAllPages } from './read-all-pages';
import {
  BackendSale,
  BackendStaffMovement,
  EconomyWindow,
  MOVEMENT_FILTERS,
  MovementFilter,
  SalesWindow,
  StaffEconomySummary,
  StaffStudent,
  withoutIds,
} from './staff-economy';

const ROSTER_PAGE_SIZE = 100;
/** Largest page the movements endpoint takes. */
const MOVEMENTS_PAGE_SIZE = 100;
/**
 * Most pages read for one list: 2000 movements. The table joins the movements of a transaction
 * into one row, so it needs all of them to cut pages of the same size; a longer period is cut.
 */
export const MAX_MOVEMENT_PAGES = 20;
/** Pages in flight at once while reading them all: the list waits a little, the server is spared. */
export const READ_CONCURRENCY = 4;
const SALES_PAGE_SIZE = 100;

/** What the movements table is asking for. */
export interface StaffMovementsQuery {
  courseId: string;
  window: EconomyWindow;
  filter: MovementFilter;
  /** Students found by the search; unset does not filter. */
  studentIds?: readonly string[];
}

/** Page of Mercado's sales: its counters sit under `page`. */
interface SalesPage {
  content: BackendSale[];
  page?: { totalPages: number; totalElements?: number };
}

/** The sales of a window, by order reference in lower case, and whether the read was cut. */
export interface SalesRead {
  byOrder: ReadonlyMap<string, BackendSale>;
  /** More sales than a read takes: the chests among the rest read as purchases. */
  cut: boolean;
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

  /**
   * Every movement of the query, newest first, as one page: the server pages by ledger entry and
   * the table by transaction. Reads up to {@link MAX_MOVEMENT_PAGES}; `content.length` below
   * `totalElements` means the list was cut.
   */
  movementsResource(
    query: () => StaffMovementsQuery | undefined,
  ): ResourceRef<BackendHistoryPage<BackendStaffMovement> | undefined> {
    return rxResource({
      params: query,
      stream: ({ params: q }) =>
        readAllPages(
          page =>
            this.http.get<BackendHistoryPage<BackendStaffMovement>>(
              `${economy(q.courseId)}/movements`,
              {
                params: {
                  page,
                  size: MOVEMENTS_PAGE_SIZE,
                  ...q.window,
                  ...MOVEMENT_FILTERS[q.filter],
                  ...(q.studentIds ? { student_id: q.studentIds } : {}),
                },
                context: skipErrorToast(),
              },
            ),
          row => `${row.resource}-${(row.coins ?? row.lives ?? row.item)?.id ?? ''}`,
          first => first.totalPages,
          (first, content) => ({ ...first, content, size: content.length, totalPages: 1 }),
          MAX_MOVEMENT_PAGES,
          READ_CONCURRENCY,
        ),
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

  /**
   * Participants of the course, to name each row and to search them: the students by default;
   * with `role` null, everybody, to name who made a manual adjustment.
   */
  rosterResource(
    courseId: () => string | undefined,
    role: string | null = 'STUDENT',
  ): ResourceRef<StaffStudent[] | undefined> {
    return rxResource({
      params: courseId,
      stream: ({ params: id }) => {
        const url = COHORT_PARTICIPANTS_ENDPOINT.replace('{cohortId}', encodeURIComponent(id));
        return readAllPages(
          page =>
            this.http.get<CohortParticipantPageResponse>(url, {
              params: { ...(role ? { role } : {}), page, size: ROSTER_PAGE_SIZE },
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
   * The sales of the course in a window, by order reference in lower case: what each direct
   * purchase bought and whether it was a chest. A failure is an error of the read: the rows keep
   * the plain title, and the screen says the purchases and chests may be mixed up.
   */
  sales(courseId: string, window: SalesWindow): Observable<SalesRead> {
    const url = `/market/courses/${encodeURIComponent(courseId)}/sales/history`;
    return readAllPages(
      page =>
        this.http.get<SalesPage>(url, {
          params: { ...window, page, size: SALES_PAGE_SIZE },
          context: skipErrorToast(),
        }),
      sale => sale.orderRef ?? '',
      first => first.page?.totalPages,
      (first, content) => ({ ...first, content }),
      MAX_MOVEMENT_PAGES,
      READ_CONCURRENCY,
    ).pipe(
      map((page): SalesRead => ({
        byOrder: new Map(
          page.content.flatMap(sale =>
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
        cut: page.content.length < (page.page?.totalElements ?? 0),
      })),
    );
  }

  /**
   * What the signed-in person may adjust on the cohort. A 403 means they cannot: the screen hides
   * the adjustment, so the failure is told by its absence.
   */
  coinGrantPolicyResource(
    courseId: () => string | undefined,
  ): ResourceRef<CoinGrantPolicy | undefined> {
    return rxResource({
      params: courseId,
      stream: ({ params: id }) =>
        // error-toast-exempt: the policy only decides whether the button shows; without it, it hides.
        this.http.get<CoinGrantPolicy>(ACCOUNTING_ENDPOINTS.coinGrantPolicy(id), {
          context: skipErrorToast(),
        }),
    });
  }

  /**
   * Credits or debits coins by hand. `201` the first time, `200` for a retry of the same grant
   * id: both carry the same body. Quiet: the panel tells every failure next to the data the
   * person loaded, so they can fix it and retry.
   */
  grantCoins(courseId: string, request: CoinGrantRequest): Observable<CoinGrantResponse> {
    return this.http.post<CoinGrantResponse, CoinGrantRequest>(
      ACCOUNTING_ENDPOINTS.coinGrants(courseId),
      request,
      { context: skipErrorToast() },
    );
  }

  /**
   * Students with an active account in the cohort: the only ones an adjustment can reach. Every
   * page of `.../accounts/balances`, quiet: the panel says the list could not be read.
   */
  activeAccountsResource(
    courseId: () => string | undefined,
  ): ResourceRef<ReadonlySet<string> | undefined> {
    return rxResource({
      params: courseId,
      stream: ({ params: id }) =>
        readAllPages(
          page =>
            this.http.get<{ content: CourseBalance[]; totalPages?: number }>(
              ACCOUNTING_ENDPOINTS.courseBalances(id),
              {
                params: { page, size: COURSE_BALANCES_PAGE_SIZE, status: 'ACTIVE' },
                context: skipErrorToast(),
              },
            ),
          account => account.studentId,
          first => first.totalPages,
          (first, content) => ({ ...first, content }),
        ).pipe(map(({ content }) => new Set(content.map(account => account.studentId)))),
    });
  }

  /**
   * The accounts of some students of a cohort, active and inactive, in reads of at most 100
   * students each. Quiet: it only adds the detail of a refused adjustment, which is told anyway.
   */
  draftAccounts(courseId: string, studentIds: readonly string[]): Observable<DraftAccounts> {
    const chunks: string[][] = [];
    for (let start = 0; start < studentIds.length; start += COURSE_BALANCES_PAGE_SIZE) {
      chunks.push(studentIds.slice(start, start + COURSE_BALANCES_PAGE_SIZE));
    }
    const read = (status: 'ACTIVE' | 'INACTIVE'): Observable<CourseBalance[]> =>
      forkJoin(
        chunks.map(ids =>
          this.http
            .get<{ content: CourseBalance[] }>(ACCOUNTING_ENDPOINTS.courseBalances(courseId), {
              params: { size: COURSE_BALANCES_PAGE_SIZE, status, student_id: ids },
              context: skipErrorToast(),
            })
            .pipe(map(page => page.content)),
        ),
      ).pipe(map(pages => pages.flat()));
    return forkJoin({ active: read('ACTIVE'), inactive: read('INACTIVE') }).pipe(
      map(({ active, inactive }) => ({
        active: new Map(active.map(account => [account.studentId, account])),
        inactive: new Set(inactive.map(account => account.studentId)),
      })),
    );
  }
}
