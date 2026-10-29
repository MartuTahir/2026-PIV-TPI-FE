import { HttpErrorResponse } from '@angular/common/http';
import { computed, effect, inject, untracked } from '@angular/core';

import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';

import { httpStatusOf } from '../../../core/interceptors/auth.interceptor';
import { ApiError } from '../../../core/models/problem-details.model';
import { canRetryCourseCredits, sameCreditQuery } from './course-ai-credit-context';
import type {
  CourseCreditQuery,
  CourseCreditHistoryQuery,
  ProfessorCreditStudent,
  ProfessorCreditMovement,
} from './course-ai-credit.models';
import { CourseAiCreditsService } from './course-ai-credits.service';

/**
 * A page the loader or its validator rejected, not a transport failure: the same cursor fails
 * again.
 */
function isRejectedPage(error: unknown): boolean {
  return (
    error instanceof Error && !(error instanceof HttpErrorResponse) && !(error instanceof ApiError)
  );
}

interface CursorState {
  studentsContext: CourseCreditQuery | undefined;
  studentLoadedCursors: (string | undefined)[];
  studentsRefreshRequest:
    { query: CourseCreditQuery; pageCount: number; revision: number } | undefined;
  studentsCursor: string | undefined;
  loadedStudents: ProfessorCreditStudent[];
  studentsNextCursor: string | null;
  studentsAsOf: string | null;
  unconfirmedCandidates: number;
  historyContext: CourseCreditHistoryQuery | undefined;
  historyCursor: string | undefined;
  loadedHistory: ProfessorCreditMovement[];
  historyNextCursor: string | null;
  historyAsOf: string | null;
}

/** Adds a page to the records already loaded, replacing any record with the same key. */
function mergeByKey<T>(loaded: T[], page: T[], key: (item: T) => string): T[] {
  const unique = new Map(loaded.map(item => [key(item), item]));
  for (const item of page) unique.set(key(item), item);
  return [...unique.values()];
}

/** Page-local state: changing session, cohort, student, view or dates cancels the old cursor. */
export const CourseAiCreditCursorStore = signalStore(
  withState<CursorState>({
    studentsContext: undefined,
    studentLoadedCursors: [],
    studentsRefreshRequest: undefined,
    studentsCursor: undefined,
    loadedStudents: [],
    studentsNextCursor: null,
    studentsAsOf: null,
    unconfirmedCandidates: 0,
    historyContext: undefined,
    historyCursor: undefined,
    loadedHistory: [],
    historyNextCursor: null,
    historyAsOf: null,
  }),
  withProps(store => ({
    studentsRefresh: inject(CourseAiCreditsService).studentsSnapshotResource(() =>
      store.studentsRefreshRequest(),
    ),
    studentsPage: inject(CourseAiCreditsService).studentsResource(() => {
      const q = store.studentsContext();
      return q
        ? {
            ...q,
            cursor: store.studentsCursor(),
            seenCursors: untracked(store.studentLoadedCursors),
          }
        : undefined;
    }),
    historyPage: inject(CourseAiCreditsService).historyResource(() => {
      const q = store.historyContext();
      return q ? { ...q, cursor: store.historyCursor() } : undefined;
    }),
  })),
  withComputed(store => {
    // A 401/403 hides personal records at once; nothing is shown again until the context changes.
    const studentsDenied = computed(
      () =>
        !canRetryCourseCredits(store.studentsPage.error()) ||
        !canRetryCourseCredits(store.studentsRefresh.error()),
    );
    const historyDenied = computed(() => !canRetryCourseCredits(store.historyPage.error()));
    return {
      studentItems: computed(() => (studentsDenied() ? [] : store.loadedStudents())),
      historyItems: computed(() => (historyDenied() ? [] : store.loadedHistory())),
    };
  }),
  withMethods(store => ({
    /** Whether the loaded students belong to this query (stale rows are never shown). */
    isStudentsQuery(query: CourseCreditQuery | undefined): boolean {
      return sameCreditQuery(store.studentsContext(), query);
    },
    /** Whether the loaded history belongs to this query (stale rows are never shown). */
    isHistoryQuery(query: CourseCreditHistoryQuery | undefined): boolean {
      return sameCreditQuery(store.historyContext(), query);
    },
    setStudentsQuery(query: CourseCreditQuery | undefined): void {
      if (sameCreditQuery(query, store.studentsContext())) return;
      store.studentsRefresh.set(undefined);
      if (!query) store.studentsPage.set(undefined);
      patchState(store, {
        studentsContext: query,
        studentsRefreshRequest: undefined,
        studentLoadedCursors: [],
        studentsCursor: undefined,
        loadedStudents: [],
        studentsNextCursor: null,
        studentsAsOf: null,
        unconfirmedCandidates: 0,
      });
    },
    setHistoryQuery(query: CourseCreditHistoryQuery | undefined): void {
      if (sameCreditQuery(query, store.historyContext())) return;
      if (!query) store.historyPage.set(undefined);
      patchState(store, {
        historyContext: query,
        historyCursor: undefined,
        loadedHistory: [],
        historyNextCursor: null,
        historyAsOf: null,
      });
    },
    moreStudents(): void {
      if (
        !store.studentsRefresh.isLoading() &&
        !store.studentsPage.isLoading() &&
        !store.studentsPage.error() &&
        store.studentsNextCursor() !== null
      )
        patchState(store, { studentsCursor: store.studentsNextCursor()! });
    },
    moreHistory(): void {
      if (
        !store.historyPage.isLoading() &&
        !store.historyPage.error() &&
        store.historyNextCursor() !== null
      )
        patchState(store, { historyCursor: store.historyNextCursor()! });
    },
    refreshStudentsInBackground(): void {
      const query = store.studentsContext();
      if (
        !query ||
        !store.studentsAsOf() ||
        store.studentsPage.isLoading() ||
        store.studentsRefresh.isLoading() ||
        !canRetryCourseCredits(store.studentsRefresh.error()) ||
        store.studentsPage.error()
      )
        return;
      patchState(store, {
        studentsRefreshRequest: {
          query,
          pageCount: Math.max(1, store.studentLoadedCursors().length),
          revision: (store.studentsRefreshRequest()?.revision ?? 0) + 1,
        },
      });
    },
    refreshStudents(): void {
      const first = store.studentsCursor() === undefined;
      // A snapshot read before a write must never publish after it: cancel it, like a context change.
      store.studentsRefresh.set(undefined);
      patchState(store, {
        studentsRefreshRequest: undefined,
        studentsCursor: undefined,
        studentLoadedCursors: [],
        loadedStudents: [],
        studentsNextCursor: null,
        studentsAsOf: null,
        unconfirmedCandidates: 0,
      });
      if (first) store.studentsPage.reload();
    },
    refreshHistory(): void {
      const first = store.historyCursor() === undefined;
      patchState(store, {
        historyCursor: undefined,
        loadedHistory: [],
        historyNextCursor: null,
        historyAsOf: null,
      });
      if (first) store.historyPage.reload();
    },
    retryStudents(): void {
      if (store.studentsRefresh.error()) {
        this.refreshStudentsInBackground();
        return;
      }
      // A 422 or a page its validator rejected (repeated cursor, unexpected cohort) never
      // succeeds with the same cursor; only a transport failure is worth retrying as it is.
      if (
        httpStatusOf(store.studentsPage.error()) === 422 ||
        isRejectedPage(store.studentsPage.error())
      )
        this.refreshStudents();
      else store.studentsPage.reload();
    },
    retryHistory(): void {
      if (httpStatusOf(store.historyPage.error()) === 422) this.refreshHistory();
      else store.historyPage.reload();
    },
  })),
  withHooks({
    onInit(store): void {
      // Effects only accumulate resolved pages; denied access is derived in withComputed.
      effect(() => {
        if (store.studentsRefresh.status() !== 'resolved' || !store.studentsRefresh.hasValue())
          return;
        const pages = store.studentsRefresh.value();
        const last = pages?.at(-1)?.page;
        if (
          !last ||
          !sameCreditQuery(store.studentsRefreshRequest()?.query, store.studentsContext())
        )
          return;
        untracked(() =>
          patchState(store, {
            loadedStudents: mergeByKey(
              [],
              pages.flatMap(item => item.page.items),
              item => item.studentId,
            ),
            studentLoadedCursors: pages.map(item => item.cursor),
            studentsNextCursor: last.nextCursor,
            studentsAsOf: last.asOf,
            unconfirmedCandidates: last.unconfirmedCandidates,
          }),
        );
      });
      effect(() => {
        if (store.studentsPage.status() !== 'resolved' || !store.studentsPage.hasValue()) return;
        const q = store.studentsContext();
        const page = store.studentsPage.value();
        // Only a page of the current cohort is accepted.
        if (!q) return;
        if (page?.courseCohortId !== q.cohortId) return;
        untracked(() => {
          const cursor = store.studentsCursor();
          const cursors = store.studentLoadedCursors();
          patchState(store, {
            studentLoadedCursors: cursors.includes(cursor) ? cursors : [...cursors, cursor],
            loadedStudents: mergeByKey(store.loadedStudents(), page.items, item => item.studentId),
            studentsNextCursor: page.nextCursor,
            studentsAsOf: page.asOf,
            unconfirmedCandidates: page.unconfirmedCandidates,
          });
        });
      });
      effect(() => {
        if (store.historyPage.status() !== 'resolved' || !store.historyPage.hasValue()) return;
        const q = store.historyContext();
        const page = store.historyPage.value();
        // Only a page of the current cohort, student and view is accepted.
        if (!q) return;
        if (
          page?.courseCohortId !== q.cohortId ||
          page.studentId !== (q.studentId ?? null) ||
          page.view !== q.view
        )
          return;
        untracked(() =>
          patchState(store, {
            loadedHistory: mergeByKey(
              store.loadedHistory(),
              page.items,
              item => item.studentId + ':' + item.id,
            ),
            historyNextCursor: page.nextCursor,
            historyAsOf: page.asOf,
          }),
        );
      });
    },
  }),
);
