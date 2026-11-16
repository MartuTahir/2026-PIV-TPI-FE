import { computed, inject } from '@angular/core';

import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';

import { PrivacyApi } from './privacy.api';
import { safeValue } from './safe-value';

interface MyPrivacyState {
  readonly page: number;
  readonly size: number;
  readonly selectedId: string | null;
}

/** The list of own requests shows about eight rows per page. */
export const MY_REQUESTS_PAGE_SIZE = 8;

/**
 * State of "My data and privacy": overview of the institution, own requests, instant objections and
 * the AI consent. Provide it in the panel. Resources are quiet; the panel tells their failures.
 */
export const MyPrivacyStore = signalStore(
  withState<MyPrivacyState>({ page: 0, size: MY_REQUESTS_PAGE_SIZE, selectedId: null }),
  withProps((store, api = inject(PrivacyApi)) => ({
    overview: api.overviewResource(),
    requests: api.myRequestsResource(() => ({ page: store.page(), size: store.size() })),
    aiConsent: api.aiConsentResource(),
  })),
  withComputed(store => ({
    rows: computed(() => safeValue(store.requests)?.content ?? []),
    total: computed(() => safeValue(store.requests)?.totalElements ?? 0),
    selected: computed(() =>
      safeValue(store.requests)?.content.find(r => r.id === store.selectedId()),
    ),
    /** An open request of a type blocks a new one of the same type (one open per type). */
    openTypes: computed(
      () =>
        new Set(
          (safeValue(store.requests)?.content ?? [])
            .filter(r => !['INFORMED', 'REJECTED', 'FAILED', 'CANCELLED'].includes(r.status))
            .map(r => r.type),
        ),
    ),
    /** The number of the open request of each type, to say which one blocks a new one. */
    openNumbers: computed(
      () =>
        new Map(
          (safeValue(store.requests)?.content ?? [])
            .filter(r => !['INFORMED', 'REJECTED', 'FAILED', 'CANCELLED'].includes(r.status))
            .map(r => [r.type, r.number] as const),
        ),
    ),
  })),
  withMethods(store => ({
    setPage(page: number): void {
      patchState(store, { page });
    },
    /** A new page size goes back to the first page. */
    setSize(size: number): void {
      patchState(store, { size, page: 0 });
    },
    select(id: string | null): void {
      patchState(store, { selectedId: id });
    },
    refreshRequests(): void {
      store.requests.reload();
      store.overview.reload();
    },
  })),
);
