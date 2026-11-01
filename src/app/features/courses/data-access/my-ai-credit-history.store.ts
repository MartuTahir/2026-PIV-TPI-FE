import { effect, inject, untracked } from '@angular/core';

import type { GenericIconName } from '@2026-p4-fe/ui';
import {
  patchState,
  signalStore,
  withHooks,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';

import { httpStatusOf } from '../../../core/models/problem-details.model';
import type { StudentCreditMovement } from '../../../shared/ai-credits/data-access/ai-credit.models';
import { CourseAiCreditsService } from './course-ai-credits.service';
import type { MyCreditHistoryQuery } from './course-ai-credit.models';

type HistoryContext = Omit<MyCreditHistoryQuery, 'cursor'>;
interface HistoryState {
  query: HistoryContext | undefined;
  cursor: string | undefined;
  items: StudentCreditMovement[];
  nextCursor: string | null;
  asOf: string | null;
}

const EMPTY = { cursor: undefined, items: [], nextCursor: null, asOf: null };

/**
 * The student's own history, page by page. It is provided by the page, so nothing survives a
 * session or a course: changing the course, the view or the range starts again from the first
 * page.
 */
export const MyAiCreditHistoryStore = signalStore(
  withState<HistoryState>({ query: undefined, ...EMPTY }),
  withProps(store => ({
    page: inject(CourseAiCreditsService).myHistoryResource(() => {
      const query = store.query();
      return query ? { ...query, cursor: store.cursor() } : undefined;
    }),
  })),
  withMethods(store => ({
    /** A new course, view or range starts again from the first page. */
    setQuery(query: HistoryContext | undefined): void {
      if (JSON.stringify(query) === JSON.stringify(store.query())) return;
      patchState(store, { query, ...EMPTY });
    },
    loadMore(): void {
      const cursor = store.nextCursor();
      if (cursor !== null && !store.page.isLoading() && !store.page.error())
        patchState(store, { cursor });
    },
    retry(): void {
      store.page.reload();
    },
  })),
  withHooks({
    onInit(store): void {
      effect(() => {
        const error = store.page.error();
        // A denied read hides what was loaded: it may belong to an access that no longer holds.
        if (error && [401, 403].includes(httpStatusOf(error) ?? 0)) {
          untracked(() => patchState(store, { items: [], nextCursor: null, asOf: null }));
          return;
        }
        if (store.page.status() !== 'resolved' || !store.page.hasValue()) return;
        const query = store.query();
        const page = store.page.value();
        // A late page of another course or view is ignored, never mixed into this one.
        if (!page || page.courseCohortId !== query?.cohortId || page.view !== query.view) return;
        untracked(() => {
          const unique = new Map(store.items().map(item => [item.id, item]));
          for (const item of page.items) unique.set(item.id, item);
          patchState(store, {
            items: [...unique.values()],
            nextCursor: page.nextCursor,
            asOf: page.asOf,
          });
        });
      });
    },
  }),
);

/** What the student reads for each kind of posting; an unknown kind keeps a neutral name. */
const KIND_GROUPS: Readonly<Record<string, string>> = {
  INITIAL_ALLOCATION: 'allocation',
  ALLOCATION: 'allocation',
  TOP_UP: 'topUp',
  CONSUMPTION: 'usage',
  HISTORICAL_CONSUMPTION: 'usage',
  SETTLEMENT: 'usage',
  ADJUSTMENT: 'adjustment',
  RECONCILIATION: 'adjustment',
  REQUEST_ENVELOPE: 'reservation',
  ATTEMPT_RETENTION: 'reservation',
  FIXED_RESERVATION: 'reservation',
};

export function myCreditKindKey(kind: string): string {
  return `myAiCredits.history.kinds.${KIND_GROUPS[kind] ?? 'other'}`;
}

/** The icon of each group, so the kind of a movement is recognized before reading it. */
const GROUP_ICONS: Readonly<Record<string, GenericIconName>> = {
  allocation: 'book',
  topUp: 'plus',
  usage: 'bot',
  adjustment: 'sliders',
  reservation: 'clock',
};

export function myCreditKindIcon(kind: string): GenericIconName {
  return GROUP_ICONS[KIND_GROUPS[kind] ?? ''] ?? 'scroll';
}
