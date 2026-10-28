import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import {
  GenericButton,
  GenericCallout,
  GenericPagination,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../../../core/a11y/pagination-announcer.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { UserLookupService } from '../../../../data-access/user-lookup.service';
import { AuditErrorView, describeAuditError } from '../../data-access/audit-error';
import {
  USERS_AUDIT_PAGE_SIZE,
  USER_AUDIT_KINDS,
  UserAuditQuery,
} from '../../data-access/users-audit.models';
import { userAuditActorLabel, userAuditKindLabel } from '../../data-access/users-audit.labels';
import { refreshWhileVisible } from '../../data-access/audit-live-refresh';
import { UsersAuditService } from '../../data-access/users-audit.service';
import { userAuditPersonIds } from '../../data-access/users-audit.view';
import {
  DEFAULT_PERIOD,
  PERIOD_OPTIONS,
  calculatePeriodBounds,
} from '../../ui/admin-audit-filters/admin-audit-filters.component';
import {
  PreviousStateStatus,
  UsersAuditDrawerComponent,
} from '../../ui/users-audit-drawer/users-audit-drawer.component';
import { UsersAuditTableComponent } from '../../ui/users-audit-table/users-audit-table.component';

/** Value of the kind filter that asks for every kind. */
const ALL_KINDS = 'all';

/**
 * Users and access tab of the audit screen: the history users-service keeps of accounts, the
 * whitelist, access requests, staff invitations, service clients, Git links and settings
 * (`GET /api/users/admin/audit`). users-service orders, filters and counts the whole log, so the
 * tab pages on the server. The page that hosts it provides the name lookup, so both tabs share the
 * names already read.
 */
@Component({
  selector: 'app-users-audit-panel',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    GenericButton,
    GenericCallout,
    GenericPagination,
    GenericSelect,
    GenericSkeleton,
    TPipe,
    UsersAuditDrawerComponent,
    UsersAuditTableComponent,
  ],
  templateUrl: './users-audit-panel.component.html',
  styleUrl: './users-audit-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersAuditPanelComponent {
  private readonly service = inject(UsersAuditService);
  private readonly i18n = inject(I18nPort);
  protected readonly userLookup = inject(UserLookupService);

  readonly pageSize = USERS_AUDIT_PAGE_SIZE;
  readonly kind = signal(ALL_KINDS);
  /** A relative period, counted when the tab asks; the custom range is left to the parameters tab. */
  readonly period = signal(DEFAULT_PERIOD);
  readonly page = signal(0);

  readonly kindOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: ALL_KINDS, label: this.i18n.t('admin.backoffice.audit.users.filters.allKinds') },
      ...USER_AUDIT_KINDS.map(kind => ({
        value: kind,
        label: userAuditKindLabel(this.i18n, kind),
      })),
    ];
  });

  readonly periodOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return PERIOD_OPTIONS.filter(option => option.value !== 'custom').map(option => ({
      value: option.value,
      label: this.i18n.t(option.labelKey),
    }));
  });

  readonly query = computed<UserAuditQuery>(() => {
    const { from, to } = calculatePeriodBounds(this.period(), '', '');
    const kind = this.kind();
    return { kinds: kind === ALL_KINDS ? [] : [kind], from, to, page: this.page() };
  });

  readonly auditResource = this.service.usersAuditResource(() => this.query());

  /** Only the first load shows the skeleton: a refresh keeps the table on screen. */
  readonly loading = computed(
    () => this.auditResource.isLoading() && this.auditResource.value() === undefined,
  );
  readonly entries = computed(() => this.auditResource.value()?.items ?? []);
  readonly total = computed(() => this.auditResource.value()?.total ?? 0);

  readonly failure = computed<AuditErrorView | null>(() => {
    const error: unknown = this.auditResource.error();
    this.i18n.lang();
    return error ? describeAuditError(error, this.i18n) : null;
  });

  /** Full name of each account read so far, by account id. */
  readonly names = computed<ReadonlyMap<string, string>>(
    () =>
      new Map(
        [...this.userLookup.users()].map(([id, user]) => [
          id,
          `${user.firstNames} ${user.lastNames}`.trim(),
        ]),
      ),
  );

  constructor() {
    // No service pushes audit events: the tab asks again by itself, keeping what is on screen.
    refreshWhileVisible(() => {
      if (!this.auditResource.isLoading()) {
        this.auditResource.reload();
      }
    });
    // The actors and the people inside the snapshots of the page on screen are asked by name.
    effect(() => this.userLookup.request(userAuditPersonIds(this.entries())));
  }

  readonly rangeLabel = computed(() => {
    const count = this.entries().length;
    if (count === 0) {
      return '';
    }
    const first = this.page() * this.pageSize + 1;
    this.i18n.lang();
    if (this.total() === 1) {
      return this.i18n.t('admin.backoffice.audit.table.rangeSingle');
    }
    return this.i18n.t('admin.backoffice.audit.users.table.range', {
      from: first,
      to: first + count - 1,
      total: this.total(),
    });
  });

  /** `rowId` of the entry whose detail is open. */
  readonly openRowId = signal<string | null>(null);
  readonly openEntry = computed(
    () => this.entries().find(entry => entry.rowId === this.openRowId()) ?? null,
    // A refresh brings new objects for the same rows: the open detail does not read its previous
    // state again.
    { equal: (a, b) => a?.rowId === b?.rowId },
  );

  /** The record's state right before the open entry, read only when a detail is open. */
  readonly previousResource = rxResource({
    params: () => this.openEntry() ?? undefined,
    stream: ({ params }) => this.service.previousState(params),
  });

  readonly previousStatus = computed<PreviousStateStatus>(() => {
    if (this.openEntry() === null) {
      return 'idle';
    }
    if (this.previousResource.isLoading()) {
      return 'loading';
    }
    return this.previousResource.error() ? 'failed' : 'loaded';
  });

  readonly previous = computed(() =>
    this.previousResource.error() ? null : (this.previousResource.value() ?? null),
  );

  readonly openActor = computed(() => {
    this.i18n.lang();
    const entry = this.openEntry();
    if (!entry || (!entry.actorUser && !entry.actorService)) {
      return '';
    }
    return userAuditActorLabel(this.i18n, entry, {
      names: this.names(),
      resolving: this.userLookup.pending(),
    });
  });

  /** A new filter starts from the first page and closes the open detail. */
  setKind(kind: string): void {
    this.kind.set(kind);
    this.restart();
  }

  setPeriod(period: string): void {
    this.period.set(period);
    this.restart();
  }

  goToPage(index: number): void {
    this.openRowId.set(null);
    this.page.set(Math.max(0, index));
  }

  showDetail(rowId: string): void {
    this.openRowId.set(rowId);
  }

  closeDetail(): void {
    this.openRowId.set(null);
  }

  retry(): void {
    this.auditResource.reload();
  }

  private restart(): void {
    this.openRowId.set(null);
    this.page.set(0);
  }
}
