import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject, resource } from '@angular/core';
import {
  Observable,
  catchError,
  firstValueFrom,
  from,
  fromEvent,
  map,
  mergeMap,
  of,
  takeUntil,
  toArray,
} from 'rxjs';

import { HttpErrorResponse } from '@angular/common/http';
import { CohortParticipantPageResponse } from './cohort-participant.models';
import { ApiError } from '../../../core/models/problem-details.model';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  CourseAiBudget,
  CourseAiDomains,
  CourseAiQuery,
  CourseAiSummary,
  CourseAiTimeseries,
  CourseStudentBudgets,
} from './course-ai-consumption.models';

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

  /** Calendar series explicitly sends the selected granularity. */
  timeseriesResource(
    query: () => CourseAiQuery | undefined,
  ): HttpResourceRef<CourseAiTimeseries | undefined> {
    return this.usageResource<CourseAiTimeseries>(query, '/timeseries');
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
   * Aggregate the paginated Courses roster before client-side search, sorting or an all-students command.
   * Angular resource owns cancellation; a single httpResource cannot combine multiple HTTP pages.
   */
  studentsRosterResource(
    cohortId: () => string | undefined,
  ): ResourceRef<CohortParticipantPageResponse | undefined> {
    return resource({
      params: () => cohortId(),
      loader: async ({ params: cohort, abortSignal }): Promise<CohortParticipantPageResponse> => {
        const fetchPage = (page: number): Promise<CohortParticipantPageResponse> =>
          firstValueFrom(
            this.http
              .get<CohortParticipantPageResponse>(
                `/course/course-cohorts/${encodeURIComponent(cohort)}/participants`,
                {
                  params: { page, size: 100, role: 'STUDENT' },
                  context: quiet(),
                },
              )
              .pipe(takeUntil(fromEvent(abortSignal, 'abort'))),
          );
        const first = await fetchPage(0);
        const students = [...first.content];
        for (let page = 1; page < first.totalPages; page++) {
          if (abortSignal.aborted) throw new Error('Cohort request cancelled');
          const next = await fetchPage(page);
          students.push(...next.content);
        }
        const unique = new Map(students.map(student => [student.userId, student]));
        if (unique.size < first.totalElements) throw new Error('Incomplete cohort roster');
        return {
          ...first,
          content: [...unique.values()],
          page: 0,
          size: unique.size,
          totalPages: unique.size ? 1 : 0,
          totalElements: unique.size,
        };
      },
    });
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
      if (suffix === '/timeseries') params['granularity'] = current.granularity;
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
