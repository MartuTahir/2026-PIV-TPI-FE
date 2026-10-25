import { HttpContext, HttpErrorResponse, type HttpResourceRef } from '@angular/common/http';
import { Injectable, type ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  type Observable,
  catchError,
  from,
  map,
  mergeMap,
  of,
  scan,
  startWith,
  switchMap,
  toArray,
} from 'rxjs';

import type { CohortParticipant, CohortParticipantPageResponse } from './cohort-participant.models';
import { ApiError } from '../../../core/models/problem-details.model';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import type {
  CourseAiBudget,
  CourseAiDomains,
  CourseAiQuery,
  CourseAiRoster,
  CourseAiSummary,
  CourseStudentBudgets,
} from './course-ai-consumption.models';

/** Limit fan-out after the first Courses page establishes the roster size. */
const ROSTER_CONCURRENCY = 4;
const ROSTER_PAGE_SIZE = 100;

interface RosterProgress {
  pages: ReadonlyMap<number, CohortParticipantPageResponse>;
  pendingPages: number;
  failedPages: readonly number[];
}

export interface CourseTopUpCommand {
  studentId: string;
  key: string;
}
export interface CourseTopUpOutcome {
  studentId: string;
  success: boolean;
  status?: number;
}

/** Cohort endpoints only: no global ADMIN routes or client-fabricated identity headers. */
@Injectable({ providedIn: 'root' })
export class CourseAiConsumptionService {
  private readonly http = inject(HttpGenericService);

  /** Reactive summary, paused while the cohort is unavailable. */
  summaryResource(
    query: () => CourseAiQuery | undefined,
  ): HttpResourceRef<CourseAiSummary | undefined> {
    return this.usageResource<CourseAiSummary>(query, '');
  }

  /** Domain aggregates share exactly the same filters as the summary. */
  domainsResource(
    query: () => CourseAiQuery | undefined,
  ): HttpResourceRef<CourseAiDomains | undefined> {
    return this.usageResource<CourseAiDomains>(query, '/domains');
  }

  /** Budget is lifetime/informative, independent of the analytics date range. */
  budgetResource(cohortId: () => string | undefined): HttpResourceRef<CourseAiBudget | undefined> {
    return this.budgetQuery<CourseAiBudget>(cohortId, '');
  }

  /** Existing assignments; the page joins them with the paginated Courses roster. */
  studentsResource(
    cohortId: () => string | undefined,
  ): HttpResourceRef<CourseStudentBudgets | undefined> {
    return this.budgetQuery<CourseStudentBudgets>(cohortId, '/students');
  }

  /** Set the student's absolute allocation; the caller preserves the key on uncertain retries. */
  assign(cohortId: string, studentId: string, amount: string, key: string): Observable<unknown> {
    return this.http.put(
      `${this.base(cohortId)}/ai-budget/students/${encodeURIComponent(studentId)}`,
      { allocatedUsd: amount },
      this.mutationOptions(key),
    );
  }

  /** Set one absolute allocation per selected student, atomically. */
  assignBulk(
    cohortId: string,
    studentIds: readonly string[],
    amount: string,
    key: string,
  ): Observable<unknown> {
    return this.http.post(
      `${this.base(cohortId)}/ai-budget/students/bulk`,
      { studentIds: [...studentIds], allocatedUsd: amount },
      this.mutationOptions(key),
    );
  }

  /**
   * Courses and LLM do not expose a joined, paginated budget roster. Use rxResource for this
   * multi-request fallback: cancellation unsubscribes active reads and queued pages never start.
   * Emit valid pages progressively; an incomplete snapshot is consultable but cannot be written.
   */
  studentsRosterResource(
    cohortId: () => string | undefined,
  ): ResourceRef<CourseAiRoster | undefined> {
    return rxResource({
      params: cohortId,
      stream: ({ params: cohort }) =>
        this.rosterPage(cohort, 0).pipe(
          switchMap(first => {
            validateRosterPage(first, 0);
            const initial: RosterProgress = {
              pages: new Map([[0, first]]),
              pendingPages: Math.max(0, first.totalPages - 1),
              failedPages: [],
            };
            const remaining = Array.from({ length: initial.pendingPages }, (_, index) => index + 1);
            return from(remaining).pipe(
              mergeMap(
                page =>
                  this.rosterPage(cohort, page).pipe(
                    map(response => {
                      validateRosterPage(response, page, first);
                      return { page, response };
                    }),
                    catchError(() => of({ page, response: null })),
                  ),
                ROSTER_CONCURRENCY,
              ),
              scan(
                (progress, result): RosterProgress => ({
                  pages: result.response
                    ? new Map(progress.pages).set(result.page, result.response)
                    : progress.pages,
                  pendingPages: progress.pendingPages - 1,
                  failedPages: result.response
                    ? progress.failedPages
                    : [...progress.failedPages, result.page],
                }),
                initial,
              ),
              map(progress => rosterSnapshot(first, progress)),
              startWith(rosterSnapshot(first, initial)),
            );
          }),
        ),
    });
  }

  private rosterPage(cohort: string, page: number): Observable<CohortParticipantPageResponse> {
    return this.http.get<CohortParticipantPageResponse>(
      `/course/course-cohorts/${encodeURIComponent(cohort)}/participants`,
      { params: { page, size: ROSTER_PAGE_SIZE, role: 'STUDENT' }, context: quiet() },
    );
  }

  /** True increments use the financial top-up command, never a guessed absolute replacement. */
  topUp(
    cohortId: string,
    studentId: string,
    amount: string,
    reason: string,
    key: string,
  ): Observable<unknown> {
    return this.http.post(
      `${this.base(cohortId)}/ai-budget/students/${encodeURIComponent(studentId)}/top-ups`,
      { amountUsd: amount, reason },
      this.mutationOptions(key),
    );
  }

  /** There is no atomic bulk-top-up endpoint. Preserve per-student outcomes and keys for safe retries. */
  topUpAll(
    cohortId: string,
    commands: readonly CourseTopUpCommand[],
    amount: string,
    reason: string,
  ): Observable<CourseTopUpOutcome[]> {
    return from(commands).pipe(
      mergeMap(
        command =>
          this.topUp(cohortId, command.studentId, amount, reason, command.key).pipe(
            map((): CourseTopUpOutcome => ({ studentId: command.studentId, success: true })),
            catchError((error: unknown) =>
              of<CourseTopUpOutcome>({
                studentId: command.studentId,
                success: false,
                status:
                  error instanceof ApiError
                    ? error.problem.status
                    : error instanceof HttpErrorResponse
                      ? error.status
                      : 0,
              }),
            ),
          ),
        3,
      ),
      toArray(),
    );
  }

  private usageResource<T>(
    query: () => CourseAiQuery | undefined,
    suffix: string,
  ): HttpResourceRef<T | undefined> {
    return this.http.resource<T>(() => {
      const current = query();
      if (!current?.cohortId) return undefined;
      const params: Record<string, string | boolean> = {
        from: current.from,
        to: current.to,
        include_non_ai: current.includeNonAi,
      };
      return {
        url: `${this.base(current.cohortId)}/ai-consumption${suffix}`,
        params,
        context: quiet(),
      };
    });
  }

  private budgetQuery<T>(
    cohortId: () => string | undefined,
    suffix: string,
  ): HttpResourceRef<T | undefined> {
    return this.http.resource<T>(() => {
      const id = cohortId();
      return id ? { url: `${this.base(id)}/ai-budget${suffix}`, context: quiet() } : undefined;
    });
  }

  private mutationOptions(key: string): { headers: Record<string, string>; context: HttpContext } {
    return { headers: { 'Idempotency-Key': key }, context: quiet() };
  }

  private base(cohortId: string): string {
    return `/llm/courses/${encodeURIComponent(cohortId)}`;
  }
}

function quiet(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

/** Whether a participant has a user account, the only kind that can hold an AI budget. */
function hasAccount(participant: CohortParticipant): boolean {
  return typeof participant.userId === 'string' && participant.userId.trim() !== '';
}

/**
 * Whether a participant is an invitation still pending, sent to someone without an account yet:
 * Courses lists it with status `PENDING` and no `user_id` at all. It is left out of the roster; any
 * other participant without an account (a blank id included) is a malformed page.
 */
export function isPendingInvitation(participant: CohortParticipant): boolean {
  const userId: unknown = participant.userId;
  return (userId === undefined || userId === null) && participant.status === 'PENDING';
}

/** Reject malformed pagination rather than issuing an unbounded or incorrectly scoped scan. */
function validateRosterPage(
  page: CohortParticipantPageResponse,
  index: number,
  first?: CohortParticipantPageResponse,
): void {
  if (
    !Array.isArray(page.content) ||
    page.content.some(student => !hasAccount(student) && !isPendingInvitation(student)) ||
    page.page !== index ||
    !Number.isSafeInteger(page.totalPages) ||
    page.totalPages < 0 ||
    !Number.isSafeInteger(page.totalElements) ||
    page.totalElements < 0 ||
    page.totalPages > page.totalElements + 1 ||
    (page.totalPages === 0 && page.totalElements !== 0) ||
    (first && (page.totalPages !== first.totalPages || page.totalElements !== first.totalElements))
  ) {
    throw new Error('Invalid or changed cohort roster pagination');
  }
}

/** Preserve backend page order even when concurrent requests complete out of order. */
function rosterSnapshot(
  first: CohortParticipantPageResponse,
  progress: RosterProgress,
): CourseAiRoster {
  const collected = [...progress.pages.entries()]
    .sort(([left], [right]) => left - right)
    .flatMap(([, page]) => page.content);
  const accounts = collected.filter(hasAccount);
  const students = [...new Map(accounts.map(student => [student.userId, student])).values()];
  return {
    students,
    expectedCount: first.totalElements,
    // Only when there are some, so a roster without invitations keeps its former shape.
    ...(collected.length > accounts.length
      ? { pendingInvitations: collected.length - accounts.length }
      : {}),
    pendingPages: progress.pendingPages,
    failedPages: [...progress.failedPages].sort((left, right) => left - right),
    // Complete counts records, invitations included, and no account repeated.
    complete:
      progress.pendingPages === 0 &&
      progress.failedPages.length === 0 &&
      students.length === accounts.length &&
      collected.length === first.totalElements,
  };
}
