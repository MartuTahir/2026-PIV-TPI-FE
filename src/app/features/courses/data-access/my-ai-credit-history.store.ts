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
import { domainLabelKey } from '../../admin/slices/17-ai-consumption/data-access/ai-domain-labels';
import type {
  CreditDirection,
  StudentCreditMovement,
} from '../../../shared/ai-credits/data-access/ai-credit.models';
import { CourseAiCreditsService } from './course-ai-credits.service';
import type { MyCreditHistoryQuery } from './course-ai-credit.models';

type HistoryContext = Omit<MyCreditHistoryQuery, 'cursor'>;
interface HistoryState {
  query: HistoryContext | undefined;
  cursor: string | undefined;
  items: StudentCreditMovement[];
  nextCursor: string | null;
  asOf: string | null;
  /** A refresh asked for while a read was running, done as soon as that read ends. */
  refreshPending: boolean;
}

const EMPTY = { cursor: undefined, items: [], nextCursor: null, asOf: null, refreshPending: false };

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
    /**
     * Reads the history again from its first page, which replaces the list: a use of the assistance
     * or a top-up made elsewhere shows up without waiting for a new course or range.
     */
    refresh(): void {
      if (!store.query()) return;
      // A read still running ("Ver más", say) would overtake it: the refresh waits for that read
      // instead of being lost, so a movement that moved the balance meanwhile still shows up.
      if (store.page.isLoading()) {
        patchState(store, { refreshPending: true });
        return;
      }
      patchState(store, { refreshPending: false });
      if (store.cursor() === undefined) store.page.reload();
      else patchState(store, { cursor: undefined });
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
          // The first page starts the list again; a later page is added to what was loaded.
          const first = store.cursor() === undefined;
          const unique = new Map(first ? [] : store.items().map(item => [item.id, item]));
          for (const item of page.items) unique.set(item.id, item);
          patchState(store, {
            items: [...unique.values()],
            nextCursor: page.nextCursor,
            asOf: page.asOf,
          });
        });
      });
      effect(() => {
        if (!store.refreshPending() || store.page.isLoading()) return;
        // A denied read hides the history: there is nothing to refresh until access comes back.
        if ([401, 403].includes(httpStatusOf(store.page.error()) ?? 0)) {
          untracked(() => patchState(store, { refreshPending: false }));
          return;
        }
        untracked(() => store.refresh());
      });
    },
  }),
);

/**
 * What the student reads for each kind of posting; an unknown kind keeps a neutral name. The
 * reservation kinds are not listed by the MOVEMENTS view this page reads (reservations are only a
 * notice); they keep a name in case the service ever sends one, instead of a technical code.
 */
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

/**
 * The group the student reads. An adjustment corrects the charge of a use once its real cost is
 * known, so its name follows the direction the service sent: credits given back, an extra charge,
 * or a confirmation that moved nothing.
 */
function myCreditGroup(kind: string, direction: CreditDirection): string {
  const group = KIND_GROUPS[kind] ?? 'other';
  if (group !== 'adjustment') return group;
  return direction === 'CREDIT' ? 'refund' : direction === 'DEBIT' ? 'extraCharge' : 'confirmed';
}

export function myCreditKindKey(kind: string, direction: CreditDirection): string {
  return `myAiCredits.history.kinds.${myCreditGroup(kind, direction)}`;
}

/** A short reason beside the time, only for the groups whose name alone may not say why. */
const GROUP_NOTES: ReadonlySet<string> = new Set(['refund', 'extraCharge', 'confirmed']);

export function myCreditKindNote(kind: string, direction: CreditDirection): string | null {
  const group = myCreditGroup(kind, direction);
  return GROUP_NOTES.has(group) ? `myAiCredits.history.notes.${group}` : null;
}

/**
 * What a movement was used for, named as the professor and admin screens name it. A movement with
 * no domain (an allocation, a top-up) or with no caller recorded (`unattributed`) says nothing:
 * "no feature reported" tells the student nothing they can act on.
 */
export function myCreditDomainKey(domain: string | null | undefined): string | null {
  return domain && domain !== 'unattributed' ? domainLabelKey(domain) : null;
}

/** The icon of each group, so the kind of a movement is recognized before reading it. */
const GROUP_ICONS: Readonly<Record<string, GenericIconName>> = {
  allocation: 'book',
  topUp: 'plus',
  usage: 'bot',
  refund: 'undo',
  extraCharge: 'trending-up',
  confirmed: 'check',
  reservation: 'clock',
};

export function myCreditKindIcon(kind: string, direction: CreditDirection): GenericIconName {
  return GROUP_ICONS[myCreditGroup(kind, direction)] ?? 'scroll';
}
