import { computed, inject } from '@angular/core';

import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withProps,
  withState,
} from '@ngrx/signals';

import { PrivacyConsoleApi } from './privacy-console.api';
import { CLOSED_STATUSES, type PrivacyScope } from './privacy.models';
import { safeValue } from './safe-value';

interface InboxState {
  readonly scope: PrivacyScope;
  readonly status: string | null;
  readonly page: number;
  readonly size: number;
  readonly selectedId: string | null;
}

/** A back-office list shows about eight rows per page (backoffice list rule). */
export const INBOX_PAGE_SIZE = 8;

/**
 * State of the inbox of a privacy console. One store serves the organization back office and the
 * platform console: only `scope` differs. Provide it at the page, never at the root, so each
 * console owns its filters. Its resources are quiet and the page tells their failures.
 */
export const PrivacyInboxStore = signalStore(
  withState<InboxState>({
    scope: 'admin',
    status: null,
    page: 0,
    size: INBOX_PAGE_SIZE,
    selectedId: null,
  }),
  withProps((store, api = inject(PrivacyConsoleApi)) => ({
    inbox: api.inboxResource(
      () => store.scope(),
      () => ({ status: store.status() ?? undefined, page: store.page(), size: store.size() }),
    ),
    summary: api.summaryResource(() => store.scope()),
    tasks: api.tasksResource(() => store.scope()),
  })),
  withComputed(store => ({
    rows: computed(() => safeValue(store.inbox)?.content ?? []),
    total: computed(() => safeValue(store.inbox)?.totalElements ?? 0),
    overdueCount: computed(() => safeValue(store.summary)?.overdue ?? 0),
    openCount: computed(() =>
      Object.entries(safeValue(store.summary)?.byStatus ?? {})
        .filter(([status]) => !CLOSED_STATUSES.includes(status as (typeof CLOSED_STATUSES)[number]))
        .reduce((sum, [, count]) => sum + count, 0),
    ),
    pendingCount: computed(() => safeValue(store.tasks)?.openCount ?? 0),
  })),
  withMethods(store => ({
    setScope(scope: PrivacyScope): void {
      patchState(store, { scope, status: null, page: 0, selectedId: null });
    },
    setStatus(status: string | null): void {
      patchState(store, { status, page: 0 });
    },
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
    /** Re-reads the list, the counters and the pending tasks after an action. */
    refresh(): void {
      store.inbox.reload();
      store.summary.reload();
      store.tasks.reload();
    },
  })),
);
