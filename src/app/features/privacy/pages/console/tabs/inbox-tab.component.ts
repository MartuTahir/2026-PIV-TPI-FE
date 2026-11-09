import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import {
  GenericBadge,
  GenericPagination,
  GenericSelect,
  GenericStat,
  GenericTable,
  GenericTableCell,
  type GenericSelectOption,
  type GenericTableAction,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { INBOX_PAGE_SIZE, PrivacyInboxStore } from '../../../data-access/privacy-inbox.store';
import { REQUEST_STATUSES } from '../../../data-access/privacy.models';
import { DeadlineSemaphoreComponent } from '../../../ui/deadline-semaphore/deadline-semaphore.component';
import { RequestDrawerComponent } from '../../request-drawer/request-drawer.component';

/**
 * Inbox of requests: KPIs, a status filter, about eight rows per page, the deadline semaphore and an
 * "overdue" mark. An overdue request stays in the inbox: it closes when it is answered.
 */
@Component({
  selector: 'app-privacy-inbox-tab',
  standalone: true,
  imports: [
    DeadlineSemaphoreComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericPagination,
    GenericSelect,
    GenericStat,
    GenericTable,
    GenericTableCell,
    RequestDrawerComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="kpis">
      <generic-stat [label]="'privacy.inbox.kpis.open' | t" [value]="store.openCount()" />
      <generic-stat
        [label]="'privacy.inbox.kpis.overdue' | t"
        [value]="store.overdueCount()"
        [tone]="store.overdueCount() > 0 ? 'danger' : 'neutral'"
      />
      <generic-stat [label]="'privacy.inbox.kpis.pending' | t" [value]="store.pendingCount()" />
    </div>

    <generic-select
      class="filter"
      [label]="'privacy.inbox.filter' | t"
      [options]="statusOptions()"
      [value]="store.status() ?? ''"
      (valueChange)="store.setStatus($event || null)"
    />

    @if (store.inbox.error()) {
      <app-error-state
        [description]="'privacy.inbox.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="store.refresh()"
      />
    } @else {
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [actions]="actions()"
        [pageSize]="8"
        [caption]="'privacy.inbox.caption' | t"
        [emptyMessage]="'privacy.inbox.empty' | t"
        (actionClick)="store.select($any($event).row['id'])"
      >
        <ng-template genericTableCell="status" let-row>
          <generic-badge
            [tone]="
              row['status'] === 'REJECTED' || row['status'] === 'FAILED'
                ? 'danger'
                : row['status'] === 'INFORMED'
                  ? 'success'
                  : 'primary'
            "
          >
            {{ 'privacy.status.' + row['status'] | t }}
          </generic-badge>
        </ng-template>
        <ng-template genericTableCell="deadline" let-row>
          <app-deadline-semaphore
            [status]="row['status']"
            [dueAt]="row['dueAt'] ?? undefined"
            [warningAt]="row['warningAt'] ?? undefined"
            [overdue]="row['overdue']"
          />
        </ng-template>
        <ng-template genericTableCell="tier" let-row>
          @if (row['tierCode']) {
            <generic-badge tone="neutral" size="sm">
              {{ 'privacy.tiers.' + row['tierCode'] | t }}
            </generic-badge>
          }
          @if (row['tierCode'] === 'PLATFORM_PEER' && row['own']) {
            <generic-badge tone="gold" size="sm">
              {{ 'privacy.drawer.needsOtherSuperAdmin' | t }}
            </generic-badge>
          }
        </ng-template>
      </generic-table>
      @if (store.total() > INBOX_PAGE_SIZE) {
        <generic-pagination
          [page]="store.page()"
          [total]="store.total()"
          [pageSize]="INBOX_PAGE_SIZE"
          (pageChange)="store.setPage($event)"
        />
      }
    }

    <app-request-drawer
      [scope]="store.scope()"
      [requestId]="store.selectedId()"
      (closed)="store.select(null)"
      (changed)="store.refresh()"
    />
  `,
  styles: `
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: var(--space-3, 0.75rem);
      margin-bottom: var(--space-4, 1rem);
    }
    .filter {
      display: block;
      max-width: 20rem;
      margin-bottom: var(--space-4, 1rem);
    }
  `,
})
export class InboxTabComponent {
  protected readonly store = inject(PrivacyInboxStore);
  private readonly i18n = inject(I18nPort);
  protected readonly INBOX_PAGE_SIZE = INBOX_PAGE_SIZE;

  protected readonly statusOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('privacy.inbox.allStatuses') },
      ...REQUEST_STATUSES.map(value => ({ value, label: this.i18n.t(`privacy.status.${value}`) })),
    ];
  });

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'number', header: this.i18n.t('privacy.requests.number'), priority: 'primary' },
      { key: 'typeName', header: this.i18n.t('privacy.requests.type'), priority: 'primary' },
      { key: 'status', header: this.i18n.t('privacy.requests.status'), priority: 'primary' },
      { key: 'deadline', header: this.i18n.t('privacy.requests.deadline') },
      { key: 'tier', header: this.i18n.t('privacy.inbox.tier') },
    ];
  });

  protected readonly actions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [{ id: 'open', label: this.i18n.t('privacy.inbox.open'), icon: 'eye' }];
  });

  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return this.store.rows().map(request => ({
      id: request.id,
      number: request.number,
      typeName: this.i18n.t(`privacy.types.${request.type}.title`),
      status: request.status,
      dueAt: request.dueAt ?? null,
      warningAt: request.warningAt ?? null,
      overdue: request.overdue ?? false,
      deadline: '',
      tier: '',
      tierCode: request.resolutionTier ?? null,
      own: request.isOwn ?? false,
    }));
  });
}
