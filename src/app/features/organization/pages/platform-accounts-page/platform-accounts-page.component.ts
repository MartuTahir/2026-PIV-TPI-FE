import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericContentCard,
  GenericConfirmModal,
  GenericEmptyState,
  GenericInput,
  GenericPagination,
  GenericSkeleton,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import {
  CreatedPlatformAccount,
  PermissionPack,
  PlatformAccount,
} from '../../data-access/access-admin.models';
import { AccessAdminService } from '../../data-access/access-admin.service';
import { PlatformAccountsService } from '../../data-access/platform-accounts.service';

const PAGE_SIZE_OPTIONS = [10, 20];
const VIEW_PREFERENCE_KEY = 'tpi.view.organization.platform-accounts';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readViewPreference(): ViewMode {
  try {
    const saved = globalThis.localStorage?.getItem(VIEW_PREFERENCE_KEY);
    return saved === 'cards' || saved === 'list' ? saved : 'list';
  } catch {
    return 'list';
  }
}

function writeViewPreference(mode: ViewMode): void {
  try {
    globalThis.localStorage?.setItem(VIEW_PREFERENCE_KEY, mode);
  } catch {
    // The account list remains usable when local preferences are unavailable.
  }
}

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
    DatePipe,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericContentCard,
    GenericEmptyState,
    GenericInput,
    GenericConfirmModal,
    GenericPagination,
    GenericSkeleton,
    GenericViewToggle,
    RouterLink,
    TPipe,
  ],
  templateUrl: './platform-accounts-page.component.html',
  styleUrl: './platform-accounts-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformAccountsPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  private readonly accessAdminService = inject(AccessAdminService);
  private readonly accountsService = inject(PlatformAccountsService);

  readonly pageIndex = signal(0);
  readonly pageSize = signal(20);
  readonly view = signal<ViewMode>(readViewPreference());
  readonly firstNames = signal('');
  readonly lastNames = signal('');
  readonly email = signal('');
  readonly formSubmitted = signal(false);
  readonly creating = signal(false);
  readonly createdAccount = signal<CreatedPlatformAccount | null>(null);
  readonly createError = signal<string | null>(null);
  readonly lifecycleError = signal<string | null>(null);
  readonly lifecycleSuccess = signal<string | null>(null);
  readonly mutatingAccountId = signal<string | null>(null);
  readonly suspendTarget = signal<PlatformAccount | null>(null);
  readonly suspendConfirmationOpen = signal(false);
  readonly skeletonItems = [0, 1, 2, 3, 4, 5];
  readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  readonly listHeading = viewChild<ElementRef<HTMLHeadingElement>>('listHeading');

  protected readonly canRead = computed(() => this.permissions.can('readPlatformAccounts'));
  protected readonly canManage = computed(() => this.permissions.can('managePlatformAccounts'));
  protected readonly canReadAccess = computed(() => this.permissions.can('readPlatformAccess'));
  protected readonly platformPacks = this.accessAdminService.packs(() =>
    this.canManage() ? 'platform' : undefined,
  );
  protected readonly defaultPack = computed(
    () =>
      this.platformPacks
        .value()
        ?.find(
          pack => pack.defaultForRole === true || pack.defaultForRole === 'PLATFORM_SUPER_ADMIN',
        ) ?? null,
  );
  protected readonly emailError = computed(() => {
    if (!this.formSubmitted()) return '';
    return EMAIL_PATTERN.test(this.email().trim())
      ? ''
      : 'organization.platformAccounts.emailInvalid';
  });
  protected readonly nameError = computed(() =>
    this.formSubmitted() && !this.firstNames().trim()
      ? 'organization.platformAccounts.firstNamesRequired'
      : '',
  );
  protected readonly lastNameError = computed(() =>
    this.formSubmitted() && !this.lastNames().trim()
      ? 'organization.platformAccounts.lastNamesRequired'
      : '',
  );
  protected readonly page = this.accountsService.page(() =>
    this.canRead() ? { page: this.pageIndex(), size: this.pageSize() } : undefined,
  );
  protected readonly items = computed(() => this.page.value()?.items ?? []);
  protected readonly totalItems = computed(() => this.page.value()?.totalElements ?? 0);
  protected readonly totalPages = computed(() => this.page.value()?.totalPages ?? 0);
  protected readonly pageSummary = computed(() => {
    const total = this.totalItems();
    const from = total === 0 ? 0 : this.pageIndex() * this.pageSize() + 1;
    const to = Math.min(this.pageIndex() * this.pageSize() + this.items().length, total);
    return this.i18n.t('common.pagination.summary', {
      from,
      to,
      total,
      noun: this.i18n.t('organization.platformAccounts.noun'),
    });
  });

  protected onViewChange(mode: ViewMode): void {
    this.view.set(mode);
    writeViewPreference(mode);
  }

  protected setPage(page: number): void {
    this.pageIndex.set(page);
    this.listHeading()?.nativeElement.focus();
  }

  protected setPageSize(size: number): void {
    if (!PAGE_SIZE_OPTIONS.includes(size)) return;
    this.pageSize.set(size);
    this.pageIndex.set(0);
  }

  protected createAccount(): void {
    this.formSubmitted.set(true);
    this.createError.set(null);
    this.createdAccount.set(null);
    const firstNames = this.firstNames().trim();
    const lastNames = this.lastNames().trim();
    const email = this.email().trim();
    if (
      !firstNames ||
      !lastNames ||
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
        this.page.reload();
      },
      error: (error: unknown) => {
        this.creating.set(false);
        this.createError.set(createErrorKey(error));
      },
    });
  }

  protected dismissCredential(): void {
    this.createdAccount.set(null);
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
    this.lifecycleError.set(null);
    this.lifecycleSuccess.set(null);
    this.mutatingAccountId.set(account.id);
    const action = isActive
      ? this.accountsService.suspend(account.id)
      : this.accountsService.reactivate(account.id);
    action.subscribe({
      next: () => {
        this.mutatingAccountId.set(null);
        this.lifecycleSuccess.set(
          isActive
            ? 'organization.platformAccounts.suspendSuccess'
            : 'organization.platformAccounts.reactivateSuccess',
        );
        this.page.reload();
      },
      error: (error: unknown) => {
        this.mutatingAccountId.set(null);
        this.lifecycleError.set(lifecycleErrorKey(error));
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

  protected statusTone(account: PlatformAccount): 'success' | 'neutral' {
    return account.status === 'ACTIVE' ? 'success' : 'neutral';
  }

  protected packName(pack: PermissionPack): string {
    const localized = this.i18n.lang() === 'en' ? pack.nameEn?.trim() : pack.nameEs?.trim();
    const spanishName = pack.nameEs?.trim();
    if (localized?.length) return localized;
    if (spanishName?.length) return spanishName;
    return pack.name;
  }

  protected retry(): void {
    this.page.reload();
  }
}
