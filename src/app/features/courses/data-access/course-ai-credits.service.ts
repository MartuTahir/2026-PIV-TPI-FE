import { HttpContext, type HttpResourceRef } from '@angular/common/http';
import { Injectable, inject, resource, untracked, type ResourceRef } from '@angular/core';

import { firstValueFrom, fromEvent, takeUntil } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import type {
  StudentCreditHistory,
  StudentCreditMovement,
  StudentCreditSummary,
} from '../../../shared/ai-credits/data-access/ai-credit.models';
import type {
  CoursePool,
  CourseCreditScope,
  CourseCreditQuery,
  CourseCreditStudentQuery,
  CourseCreditHistoryQuery,
  MyCreditHistoryQuery,
  ProfessorCreditSummary,
  ProfessorCreditStudent,
  ProfessorCreditStudentPage,
  ProfessorCreditHistory,
  ProfessorCreditMovement,
} from './course-ai-credit.models';

/**
 * Students per credit page: the contract maximum, so a course of about 150 students loads in two
 * reads and the pages can search, sort and paginate every student on the client.
 */
const STUDENTS_PAGE_LIMIT = '100';

/** Movements per history read: the contract maximum. */
export const CREDIT_HISTORY_PAGE_LIMIT = 100;
/**
 * Safety cap of a full history read: 20 pages, 2 000 movements. Past it the screen shows what was
 * read and says so, instead of reading without end.
 */
export const CREDIT_HISTORY_MAX_PAGES = 20;

/** Every movement of a history, all pages up to the cap, ready to page on the client. */
export interface CreditHistoryWindow<T> {
  readonly items: readonly T[];
  readonly asOf: string | null;
  /** The cap was reached and older movements were left out. */
  readonly capped: boolean;
}

/** The query of the full history of the signed-in student: the course and an optional range. */
export type MyCreditFullHistoryQuery = Omit<MyCreditHistoryQuery, 'cursor' | 'view'>;

/**
 * Read-only credit endpoints: the pool and the four professor projections of a cohort, and the
 * student's own balance and history. Never calls ADMIN or budget mutation APIs.
 */
@Injectable({ providedIn: 'root' })
export class CourseAiCreditsService {
  private readonly http = inject(HttpGenericService);

  poolResource(
    query: () => CourseCreditScope | undefined,
  ): HttpResourceRef<CoursePool | undefined> {
    return this.http.resource<CoursePool>(() => {
      const q = query();
      return q?.subjectId && q.cohortId
        ? {
            url: '/llm/courses/' + encodeURIComponent(q.cohortId) + '/ai-budget/credits',
            context: this.quiet(),
          }
        : undefined;
    });
  }
  /**
   * The signed-in student's own credits in a course (`GET /me/ai-consumption`). The identity comes
   * from the session, so no student id is sent, and the answer has no USD.
   */
  myCreditsResource(
    cohortId: () => string | undefined,
  ): HttpResourceRef<StudentCreditSummary | undefined> {
    return this.http.resource<StudentCreditSummary>(() => {
      const id = cohortId();
      return id
        ? {
            url: '/llm/me/ai-consumption',
            params: { course_cohort_id: id },
            context: this.quiet(),
          }
        : undefined;
    });
  }
  /**
   * One page of the signed-in student's own history (`GET /me/ai-consumption/history`): postings or
   * reservation states, by opaque cursor. Like the summary, it carries no student id and no USD.
   */
  myHistoryResource(
    query: () => MyCreditHistoryQuery | undefined,
  ): HttpResourceRef<StudentCreditHistory | undefined> {
    return this.http.resource<StudentCreditHistory>(() => {
      const q = query();
      return q
        ? {
            url: '/llm/me/ai-consumption/history',
            params: {
              course_cohort_id: q.cohortId,
              view: q.view,
              limit: '20',
              ...(q.from ? { from: q.from } : {}),
              ...(q.to ? { to: q.to } : {}),
              ...(q.cursor !== undefined ? { cursor: q.cursor } : {}),
            },
            context: this.quiet(),
          }
        : undefined;
    });
  }
  /**
   * The whole history of the signed-in student (`GET /me/ai-consumption/history`, MOVEMENTS),
   * read page after page by cursor (100 at a time, up to `CREDIT_HISTORY_MAX_PAGES`), so the
   * screen pages it with the kit paginator and a real total. The contract gives no total of its
   * own. A repeated cursor or an answer for another course is an error, never a mixed list.
   */
  myFullHistoryResource(
    query: () => MyCreditFullHistoryQuery | undefined,
  ): ResourceRef<CreditHistoryWindow<StudentCreditMovement> | undefined> {
    return resource({
      params: query,
      loader: ({ params: q, abortSignal }) =>
        this.allHistoryPages<StudentCreditHistory>(
          '/llm/me/ai-consumption/history',
          {
            course_cohort_id: q.cohortId,
            view: 'MOVEMENTS',
            ...(q.from ? { from: q.from } : {}),
            ...(q.to ? { to: q.to } : {}),
          },
          q.cohortId,
          abortSignal,
        ),
    });
  }
  /**
   * The whole movement history of one student for the teaching team
   * (`GET …/ai-consumption/credits/history?student_id=`, MOVEMENTS), read like the student's own:
   * 100 at a time up to `CREDIT_HISTORY_MAX_PAGES`, so the detail pages it with a real total.
   */
  studentFullHistoryResource(
    query: () => CourseCreditStudentQuery | undefined,
  ): ResourceRef<CreditHistoryWindow<ProfessorCreditMovement> | undefined> {
    return resource({
      params: query,
      loader: ({ params: q, abortSignal }) =>
        this.allHistoryPages<ProfessorCreditHistory>(
          this.base(q.cohortId) + '/history',
          { ...this.dates(q), view: 'MOVEMENTS', student_id: q.studentId },
          q.cohortId,
          abortSignal,
        ),
    });
  }
  summaryResource(
    query: () => CourseCreditQuery | undefined,
  ): HttpResourceRef<ProfessorCreditSummary | undefined> {
    return this.readResource(query, '', q => ({ ...this.dates(q), granularity: q.granularity }));
  }
  studentsResource(
    query: () =>
      | (CourseCreditQuery & { cursor?: string; seenCursors?: readonly (string | undefined)[] })
      | undefined,
  ): HttpResourceRef<ProfessorCreditStudentPage | undefined> {
    return this.readResource<NonNullable<ReturnType<typeof query>>, ProfessorCreditStudentPage>(
      query,
      '/students',
      q => ({
        ...this.dates(q),
        granularity: q.granularity,
        limit: STUDENTS_PAGE_LIMIT,
        ...(q.cursor !== undefined ? { cursor: q.cursor } : {}),
      }),
      page => {
        const current = untracked(query);
        if (
          page.nextCursor !== null &&
          (page.nextCursor === current?.cursor || current?.seenCursors?.includes(page.nextCursor))
        )
          throw new Error('Repeated student credit cursor');
        return page;
      },
    );
  }
  /** Re-read the loaded window using fresh opaque cursors; publish it atomically. */
  studentsSnapshotResource(
    query: () => { query: CourseCreditQuery; pageCount: number; revision: number } | undefined,
  ): ResourceRef<{ page: ProfessorCreditStudentPage; cursor?: string }[] | undefined> {
    return resource({
      params: query,
      loader: async ({ params: request, abortSignal }) => {
        const pages: { page: ProfessorCreditStudentPage; cursor?: string }[] = [];
        const visited = new Set<string>();
        let cursor: string | undefined;
        for (let index = 0; index < request.pageCount; index++) {
          abortSignal.throwIfAborted();
          const page = await firstValueFrom(
            this.http
              .get<ProfessorCreditStudentPage>(this.base(request.query.cohortId) + '/students', {
                params: {
                  ...this.dates(request.query),
                  granularity: request.query.granularity,
                  limit: STUDENTS_PAGE_LIMIT,
                  ...(cursor === undefined ? {} : { cursor }),
                },
                context: this.quiet(),
              })
              .pipe(takeUntil(fromEvent(abortSignal, 'abort'))),
            { defaultValue: undefined },
          );
          abortSignal.throwIfAborted();
          if (!page) throw new Error('Missing student credit report');
          if (page.courseCohortId !== request.query.cohortId)
            throw new Error('Unexpected cohort in credit report');
          pages.push({ page, cursor });
          if (page.nextCursor === null) break;
          if (visited.has(page.nextCursor)) throw new Error('Repeated student credit cursor');
          visited.add(page.nextCursor);
          cursor = page.nextCursor;
        }
        return pages;
      },
    });
  }
  studentResource(
    query: () => CourseCreditStudentQuery | undefined,
  ): HttpResourceRef<ProfessorCreditStudent | undefined> {
    return this.http.resource<ProfessorCreditStudent>(() => {
      const q = query();
      return q?.subjectId && q.cohortId && q.studentId
        ? {
            url: `${this.base(q.cohortId)}/students/${encodeURIComponent(q.studentId)}`,
            params: { ...this.dates(q), granularity: q.granularity },
            context: this.quiet(),
          }
        : undefined;
    });
  }
  historyResource(
    query: () => (CourseCreditHistoryQuery & { cursor?: string }) | undefined,
  ): HttpResourceRef<ProfessorCreditHistory | undefined> {
    return this.readResource(query, '/history', q => ({
      ...this.dates(q),
      view: q.view,
      limit: '20',
      ...(q.studentId ? { student_id: q.studentId } : {}),
      ...(q.cursor !== undefined ? { cursor: q.cursor } : {}),
    }));
  }
  private readResource<Q extends CourseCreditScope, T>(
    query: () => Q | undefined,
    suffix: string,
    params: (q: Q) => Record<string, string>,
    validate?: (value: T) => T,
  ): HttpResourceRef<T | undefined> {
    return this.http.resource<T>(
      () => {
        const q = query();
        return q?.subjectId && q.cohortId
          ? { url: this.base(q.cohortId) + suffix, params: params(q), context: this.quiet() }
          : undefined;
      },
      validate ? { parse: value => validate(value as T) } : undefined,
    );
  }
  /** Reads a cursor history to its end or to the cap, checking every page belongs to the course. */
  private async allHistoryPages<
    H extends {
      courseCohortId: string;
      items: readonly unknown[];
      nextCursor: string | null;
      asOf: string;
    },
  >(
    url: string,
    params: Record<string, string>,
    cohortId: string,
    abortSignal: AbortSignal,
  ): Promise<CreditHistoryWindow<H['items'][number]>> {
    const items: H['items'][number][] = [];
    const visited = new Set<string>();
    let cursor: string | undefined;
    let asOf: string | null = null;
    for (let page = 0; page < CREDIT_HISTORY_MAX_PAGES; page++) {
      abortSignal.throwIfAborted();
      const answer = await firstValueFrom(
        this.http
          .get<H>(url, {
            params: {
              ...params,
              limit: String(CREDIT_HISTORY_PAGE_LIMIT),
              ...(cursor === undefined ? {} : { cursor }),
            },
            context: this.quiet(),
          })
          .pipe(takeUntil(fromEvent(abortSignal, 'abort'))),
        { defaultValue: undefined },
      );
      abortSignal.throwIfAborted();
      if (!answer) throw new Error('Missing credit history page');
      if (answer.courseCohortId !== cohortId)
        throw new Error('Unexpected cohort in credit history');
      items.push(...answer.items);
      asOf ??= answer.asOf;
      if (answer.nextCursor === null) return { items, asOf, capped: false };
      if (visited.has(answer.nextCursor)) throw new Error('Repeated credit history cursor');
      visited.add(answer.nextCursor);
      cursor = answer.nextCursor;
    }
    return { items, asOf, capped: true };
  }
  private dates(q: CourseCreditScope): Record<string, string> {
    return { ...(q.from ? { from: q.from } : {}), ...(q.to ? { to: q.to } : {}) };
  }
  private base(cohortId: string): string {
    return `/llm/courses/${encodeURIComponent(cohortId)}/ai-consumption/credits`;
  }
  private quiet(): HttpContext {
    return new HttpContext().set(SKIP_ERROR_TOAST, true);
  }
}
