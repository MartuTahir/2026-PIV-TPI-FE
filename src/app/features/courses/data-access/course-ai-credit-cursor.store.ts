import { effect, inject, untracked } from '@angular/core';

import {
  patchState,
  signalStore,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';

import { httpStatusOf } from '../../../core/interceptors/auth.interceptor';
import type {
  CourseCreditQuery,
  CourseCreditHistoryQuery,
  ProfessorCreditStudent,
  ProfessorCreditMovement,
} from './course-ai-credit.models';
import { CourseAiCreditsService } from './course-ai-credits.service';

interface CursorState {
  studentsContext: CourseCreditQuery | undefined;
  studentLoadedCursors: (string | undefined)[];
  studentsRefreshRequest:
    { query: CourseCreditQuery; pageCount: number; revision: number } | undefined;
  studentsCursor: string | undefined;
  studentItems: ProfessorCreditStudent[];
  studentsNextCursor: string | null;
  studentsAsOf: string | null;
  unconfirmedCandidates: number;
  historyContext: CourseCreditHistoryQuery | undefined;
  historyCursor: string | undefined;
  historyItems: ProfessorCreditMovement[];
  historyNextCursor: string | null;
  historyAsOf: string | null;
}
/** Page-local state: changing session, cohort, student, view or dates cancels the old cursor. */
export const CourseAiCreditCursorStore = signalStore(
  withState<CursorState>({
    studentsContext: undefined,
    studentLoadedCursors: [],
    studentsRefreshRequest: undefined,
    studentsCursor: undefined,
    studentItems: [],
    studentsNextCursor: null,
    studentsAsOf: null,
    unconfirmedCandidates: 0,
    historyContext: undefined,
    historyCursor: undefined,
    historyItems: [],
    historyNextCursor: null,
    historyAsOf: null,
  }),
  withProps(store => ({
    studentsRefresh: inject(CourseAiCreditsService).studentsSnapshotResource(() =>
      store.studentsRefreshRequest(),
    ),
    studentsPage: inject(CourseAiCreditsService).studentsResource(() => {
      const q = store.studentsContext();
      return q ? { ...q, cursor: store.studentsCursor() } : undefined;
    }),
    historyPage: inject(CourseAiCreditsService).historyResource(() => {
      const q = store.historyContext();
      return q ? { ...q, cursor: store.historyCursor() } : undefined;
    }),
  })),
  withMethods(store => ({
    setStudentsQuery(query: CourseCreditQuery | undefined): void {
      if (JSON.stringify(query) === JSON.stringify(store.studentsContext())) return;
      store.studentsRefresh.set(undefined);
      if (!query) store.studentsPage.set(undefined);
      patchState(store, {
        studentsContext: query,
        studentsRefreshRequest: undefined,
        studentLoadedCursors: [],
        studentsCursor: undefined,
        studentItems: [],
        studentsNextCursor: null,
        studentsAsOf: null,
        unconfirmedCandidates: 0,
      });
    },
    setHistoryQuery(query: CourseCreditHistoryQuery | undefined): void {
      if (JSON.stringify(query) === JSON.stringify(store.historyContext())) return;
      if (!query) store.historyPage.set(undefined);
      patchState(store, {
        historyContext: query,
        historyCursor: undefined,
        historyItems: [],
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
        [401, 403].includes(httpStatusOf(store.studentsRefresh.error()) ?? 0) ||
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
      patchState(store, {
        studentsCursor: undefined,
        studentLoadedCursors: [],
        studentItems: [],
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
        historyItems: [],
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
      if (httpStatusOf(store.studentsPage.error()) === 422) this.refreshStudents();
      else store.studentsPage.reload();
    },
    retryHistory(): void {
      if (httpStatusOf(store.historyPage.error()) === 422) this.refreshHistory();
      else store.historyPage.reload();
    },
  })),
  withHooks({
    onInit(store): void {
      effect(() => {
        if ([401, 403].includes(httpStatusOf(store.studentsRefresh.error()) ?? 0)) {
          untracked(() =>
            patchState(store, { studentItems: [], studentsNextCursor: null, studentsAsOf: null }),
          );
          return;
        }
        if (store.studentsRefresh.status() !== 'resolved' || !store.studentsRefresh.hasValue())
          return;
        const pages = store.studentsRefresh.value();
        const last = pages?.at(-1)?.page;
        if (
          !last ||
          JSON.stringify(store.studentsRefreshRequest()?.query) !==
            JSON.stringify(store.studentsContext())
        )
          return;
        untracked(() => {
          const unique = new Map(
            pages.flatMap(item => item.page.items).map(item => [item.studentId, item]),
          );
          patchState(store, {
            studentItems: [...unique.values()],
            studentLoadedCursors: pages.map(item => item.cursor),
            studentsNextCursor: last.nextCursor,
            studentsAsOf: last.asOf,
            unconfirmedCandidates: last.unconfirmedCandidates,
          });
        });
      });
      effect(() => {
        if ([401, 403].includes(httpStatusOf(store.studentsPage.error()) ?? 0)) {
          untracked(() =>
            patchState(store, {
              studentItems: [],
              studentsNextCursor: null,
              studentsAsOf: null,
              unconfirmedCandidates: 0,
            }),
          );
          return;
        }
        if (store.studentsPage.status() !== 'resolved' || !store.studentsPage.hasValue()) return;
        const q = store.studentsContext();
        const page = store.studentsPage.value();
        if (!q) return;
        if (page?.courseCohortId !== q.cohortId) return;
        untracked(() => {
          const unique = new Map(store.studentItems().map(x => [x.studentId, x]));
          for (const item of page.items) unique.set(item.studentId, item);
          patchState(store, {
            studentLoadedCursors: store.studentLoadedCursors().includes(store.studentsCursor())
              ? store.studentLoadedCursors()
              : [...store.studentLoadedCursors(), store.studentsCursor()],
            studentItems: [...unique.values()],
            studentsNextCursor: page.nextCursor,
            studentsAsOf: page.asOf,
            unconfirmedCandidates: page.unconfirmedCandidates,
          });
        });
      });
      effect(() => {
        if ([401, 403].includes(httpStatusOf(store.historyPage.error()) ?? 0)) {
          untracked(() =>
            patchState(store, { historyItems: [], historyNextCursor: null, historyAsOf: null }),
          );
          return;
        }
        if (store.historyPage.status() !== 'resolved' || !store.historyPage.hasValue()) return;
        const q = store.historyContext();
        const page = store.historyPage.value();
        if (!q) return;
        if (
          page?.courseCohortId !== q.cohortId ||
          page.studentId !== (q.studentId ?? null) ||
          page.view !== q.view
        )
          return;
        untracked(() => {
          const unique = new Map(store.historyItems().map(x => [x.studentId + ':' + x.id, x]));
          for (const item of page.items) unique.set(item.studentId + ':' + item.id, item);
          patchState(store, {
            historyItems: [...unique.values()],
            historyNextCursor: page.nextCursor,
            historyAsOf: page.asOf,
          });
        });
      });
    },
  }),
);
