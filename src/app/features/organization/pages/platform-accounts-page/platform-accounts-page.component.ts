import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericDrawer,
  GenericDropdown,
  GenericEmptyState,
  GenericFilterChips,
  GenericInput,
  GenericSearchField,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
} from '@2026-p4-fe/ui';
import type {
  GenericMenuItem,
  GenericFilterChipOption,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { LocalDateTimePipe } from '../../../../core/format/local-date.pipes';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ApiError } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { latched } from '../../data-access/latched-permission';
import { CreatedPlatformAccount, PlatformAccount } from '../../data-access/access-admin.models';
import { isIncomplete } from '../../data-access/read-all-items';
import { PlatformAccountsService } from '../../data-access/platform-accounts.service';

/** Rows the table shows per page; every page of the directory is read, so search and sort cover all rows. */
const PAGE_SIZE = 10;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Same limits as `PlatformAccountCreateRequest` in Users. */
const NAME_MAX_LENGTH = 100;
const EMAIL_MAX_LENGTH = 255;

function createErrorKey(error: unknown): string {
  if (!(error instanceof ApiError)) return 'organization.platformAccounts.createError';
  switch (error.slug) {
    case 'duplicate-email':
      return 'organization.platformAccounts.duplicateEmail';
    case 'access-denied':
      return 'organization.platform.forbiddenDescription';
    default:
      return 'organization.platformAccounts.createError';
  }
}

function lifecycleErrorKey(error: unknown): string {
  if (!(error instanceof ApiError)) return 'organization.platformAccounts.lifecycleError';
  switch (error.slug) {
    case 'last-admin':
      return 'organization.platformAccounts.lastAdmin';
    case 'access-denied':
      return 'organization.platform.forbiddenDescription';
    default:
      return 'organization.platformAccounts.lifecycleError';
  }
}

/** Paged platform account directory, super-admin creation and lifecycle controls. */
@Component({
  selector: 'app-platform-accounts-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDrawer,
    GenericDropdown,
    GenericEmptyState,
    GenericSearchField,
    GenericFilterChips,
    GenericInput,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    LocalDateTimePipe,
    PageComponent,
    TPipe,
    OverlayFocusDirective,
  ],
  templateUrl: './platform-accounts-page.component.html',
  styleUrl: './platform-accounts-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformAccountsPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);
  private readonly accountsService = inject(PlatformAccountsService);
  private readonly toast = inject(ToastService);

  readonly pageSize = PAGE_SIZE;
  readonly createOpen = signal(false);
  readonly firstNames = signal('');
  readonly lastNames = signal('');
  readonly email = signal('');
  readonly formSubmitted = signal(false);
  readonly creating = signal(false);
  readonly createdAccount = signal<CreatedPlatformAccount | null>(null);
  readonly mutatingAccountId = signal<string | null>(null);
  readonly suspendTarget = signal<PlatformAccount | null>(null);
  readonly suspendConfirmationOpen = signal(false);

  protected readonly canRead = latched(() => this.permissions.can('readPlatformAccounts'));
  protected readonly canManage = latched(() => this.permissions.can('managePlatformAccounts'));
  protected readonly canReadAccess = latched(() => this.permissions.can('readPlatformAccess'));
  protected readonly emailError = computed(() => {
    const email = this.email().trim();
    if (!email) return this.i18n.t('organization.platformAccounts.emailInvalid');
    if (email.length > EMAIL_MAX_LENGTH) {
      return this.i18n.t('organization.platformAccounts.emailTooLong');
    }
    return EMAIL_PATTERN.test(email)
      ? ''
      : this.i18n.t('organization.platformAccounts.emailInvalid');
  });
  protected readonly nameError = computed(() =>
    this.nameProblem(this.firstNames(), 'organization.platformAccounts.firstNamesRequired'),
  );
  protected readonly lastNameError = computed(() =>
    this.nameProblem(this.lastNames(), 'organization.platformAccounts.lastNamesRequired'),
  );
  protected readonly page = this.accountsService.all(() => this.canRead());
  protected readonly items = computed(() => this.page.value()?.items ?? []);
  /** More rows exist than the screen could read: it says so instead of showing a partial list as whole. */
  protected readonly incomplete = computed(() => isIncomplete(this.page.value()));
  protected readonly incompleteDescription = computed(() =>
    this.i18n.t('organization.platform.incompleteDescription', {
      shown: this.items().length,
      total: this.page.value()?.totalElements ?? 0,
    }),
  );
  protected readonly query = signal('');
  protected readonly statusFilter = signal<string[]>([]);
  protected readonly statusOptions = computed<GenericFilterChipOption[]>(() => [
    { value: 'ACTIVE', label: this.i18n.t('organization.platform.filters.active') },
    { value: 'SUSPENDED', label: this.i18n.t('organization.platform.filters.suspended') },
  ]);
  /** Search and status filter run here, over every row read: the API filters nothing. */
  private readonly visibleItems = computed(() => {
    const text = this.query().trim().toLowerCase();
    const status = this.statusFilter();
    return this.items().filter(
      account =>
        (status.length === 0 || status.includes(account.status)) &&
        (!text || account.email.toLowerCase().includes(text)),
    );
  });

  protected readonly columns = computed<GenericTableColumn[]>(() => [
    {
      key: 'email',
      header: this.i18n.t('organization.platformAccounts.table.email'),
      sortable: true,
    },
    {
      key: 'status',
      header: this.i18n.t('organization.platformAccounts.table.status'),
      sortable: true,
    },
    {
      key: 'createdAt',
      header: this.i18n.t('organization.platformAccounts.table.createdAt'),
      sortable: true,
    },
    {
      key: 'actions',
      header: this.i18n.t('organization.permissions.table.actions'),
      align: 'right',
    },
  ]);
  protected readonly rows = computed<GenericTableRow[]>(() =>
    this.visibleItems().map(account => ({
      id: account.id,
      email: account.email,
      status: this.statusLabel(account),
      active: account.status === 'ACTIVE',
      createdAt: account.createdAt,
      actions: '',
    })),
  );
  protected readonly suspendTitle = computed(() =>
    this.i18n.t('organization.platformAccounts.suspendConfirmTitle', {
      name: this.suspendTarget()?.email ?? '',
    }),
  );

  protected accountFromRow(row: GenericTableRow): PlatformAccount | null {
    const id = row['id'];
    return this.items().find(account => account.id === id) ?? null;
  }

  protected menuItems(account: PlatformAccount): GenericMenuItem[] {
    const items: GenericMenuItem[] = [];
    if (this.canReadAccess()) {
      items.push({
        id: 'access',
        label: this.i18n.t('organization.platformAccounts.manageAccess'),
      });
    }
    if (this.canManage()) {
      const active = account.status === 'ACTIVE';
      items.push({
        id: 'status',
        label: this.i18n.t(
          active
            ? 'organization.platformAccounts.suspendAction'
            : 'organization.platformAccounts.reactivateAction',
        ),
        danger: active,
        disabled: this.mutatingAccountId() !== null,
      });
    }
    return items;
  }

  protected menuLabel(account: PlatformAccount): string {
    return this.i18n.t('organization.permissions.view.actionsFor', { name: account.email });
  }

  protected runMenu(account: PlatformAccount, item: GenericMenuItem): void {
    if (item.id === 'access') {
      void this.router.navigate(['/platform/accounts', account.id, 'access']);
    } else if (item.id === 'status') {
      this.requestStatusChange(account);
    }
  }

  protected openCreate(): void {
    this.createdAccount.set(null);
    this.formSubmitted.set(false);
    this.touchedFields.set([]);
    this.createOpen.set(true);
  }

  protected closeCreate(open: boolean): void {
    if (open) return;
    this.createOpen.set(false);
    this.createdAccount.set(null);
  }

  protected createAccount(event?: Event): void {
    event?.preventDefault();
    this.formSubmitted.set(true);
    const firstNames = this.firstNames().trim();
    const lastNames = this.lastNames().trim();
    const email = this.email().trim();
    if (
      !firstNames ||
      !lastNames ||
      firstNames.length > NAME_MAX_LENGTH ||
      lastNames.length > NAME_MAX_LENGTH ||
      email.length > EMAIL_MAX_LENGTH ||
      !EMAIL_PATTERN.test(email) ||
      !this.canManage() ||
      this.creating()
    ) {
      return;
    }

    this.creating.set(true);
    this.accountsService.create({ firstNames, lastNames, email }).subscribe({
      next: account => {
        this.creating.set(false);
        this.createdAccount.set(account);
        this.formSubmitted.set(false);
        this.firstNames.set('');
        this.lastNames.set('');
        this.email.set('');
        this.toast.success(this.i18n.t('organization.platformAccounts.createdTitle'));
        this.page.reload();
      },
      error: (error: unknown) => {
        this.creating.set(false);
        this.toast.error(this.i18n.t(createErrorKey(error)));
      },
    });
  }

  /** Suspending revokes access, so it asks first; reactivating is harmless and applies at once. */
  protected requestStatusChange(account: PlatformAccount): void {
    if (account.status !== 'ACTIVE') {
      this.changeStatus(account);
      return;
    }
    this.suspendTarget.set(account);
    this.suspendConfirmationOpen.set(true);
  }

  protected confirmSuspend(): void {
    const account = this.suspendTarget();
    this.suspendConfirmationOpen.set(false);
    this.suspendTarget.set(null);
    if (account) this.changeStatus(account);
  }

  protected changeStatus(account: PlatformAccount): void {
    if (!this.canManage() || this.mutatingAccountId()) return;
    const isActive = account.status === 'ACTIVE';
    this.mutatingAccountId.set(account.id);
    const action = isActive
      ? this.accountsService.suspend(account.id)
      : this.accountsService.reactivate(account.id);
    action.subscribe({
      next: () => {
        this.mutatingAccountId.set(null);
        this.toast.success(
          this.i18n.t(
            isActive
              ? 'organization.platformAccounts.suspendSuccess'
              : 'organization.platformAccounts.reactivateSuccess',
          ),
        );
        this.page.reload();
      },
      error: (error: unknown) => {
        this.mutatingAccountId.set(null);
        this.toast.error(this.i18n.t(lifecycleErrorKey(error)));
      },
    });
  }

  protected statusLabel(account: PlatformAccount): string {
    return this.i18n.t(
      account.status === 'ACTIVE'
        ? 'organization.platformAccounts.status.active'
        : 'organization.platformAccounts.status.suspended',
    );
  }

  private readonly touchedFields = signal<readonly string[]>([]);

  /** A field reports its error once it was left, or after the first save attempt. */
  protected shows(field: string): boolean {
    return this.formSubmitted() || this.touchedFields().includes(field);
  }

  protected touch(field: string): void {
    if (!this.touchedFields().includes(field)) this.touchedFields.update(list => [...list, field]);
  }

  private nameProblem(value: string, requiredKey: string): string {
    const name = value.trim();
    if (!name) return this.i18n.t(requiredKey);
    return name.length > NAME_MAX_LENGTH
      ? this.i18n.t('organization.platformAccounts.nameTooLong')
      : '';
  }

  protected readonly hasFilters = computed(
    () => this.query().trim() !== '' || this.statusFilter().length > 0,
  );

  protected clearFilters(): void {
    this.query.set('');
    this.statusFilter.set([]);
  }

  protected retry(): void {
    this.page.reload();
  }
}
