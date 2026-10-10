import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, map, Observable, of, Subscription } from 'rxjs';
import { AdminUsersService } from '../../data-access/admin-users.service';
import { ToastService } from '../../../../core/services/toast.service';
import { RoleLabelPipe } from '../../../../core/utils/role-label.pipe';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import {
  AdminUser,
  ReviewWhitelistRequest,
  WhitelistableRole,
  WhitelistEntry,
  WhitelistRequest,
} from '../../data-access/admin-users.model';
import {
  GenericBadge,
  GenericBreadcrumb,
  GenericBreadcrumbItem,
  GenericButton,
  GenericCard,
  GenericInput,
  GenericSearchField,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericTabItem,
  GenericTabs,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';

const ROLE_OPTIONS: GenericSelectOption[] = [
  { value: 'ADMIN', label: '' },
  { value: 'GESTOR', label: '' },
  { value: 'PROFESSOR', label: '' },
];

/** Supports the application's wrapped errors and direct HttpClient problem responses. */
function whitelistProblem(
  error: unknown,
): (Pick<ProblemDetails, 'type'> & { detail?: string }) | null {
  const value: unknown =
    error instanceof ApiError
      ? error.problem
      : error instanceof HttpErrorResponse
        ? error.error
        : null;
  if (
    typeof value !== 'object' ||
    value === null ||
    !('type' in value) ||
    typeof value.type !== 'string'
  ) {
    return null;
  }
  return {
    type: value.type,
    detail: 'detail' in value && typeof value.detail === 'string' ? value.detail : undefined,
  };
}

const ROLE_FILTER_OPTIONS: GenericSegmentedOption[] = [
  { value: '', label: 'Todos' },
  { value: 'PROFESSOR', label: 'Profesores' },
  { value: 'GESTOR', label: 'Gestores' },
];

const BREADCRUMB: GenericBreadcrumbItem[] = [
  { id: 'backoffice', label: 'Backoffice' },
  { id: 'access', label: 'Accesos' },
];

type AccessTab = 'pending' | 'enabled' | 'admins';

const STATUS_LABELS: Record<WhitelistRequest['status'], string> = {
  PENDING: 'Pendiente',
  APPROVED: 'Aprobada',
  REJECTED: 'Rechazada',
  EXPIRED: 'Vencida',
};

@Component({
  selector: 'app-whitelist-admin-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    RoleLabelPipe,
    GenericSpinner,
    GenericBadge,
    GenericBreadcrumb,
    GenericButton,
    GenericCard,
    GenericInput,
    GenericSearchField,
    GenericSegmented,
    GenericSelect,
    GenericTabs,
    GenericTextarea,
    GenericTitle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './whitelist-admin-page.component.html',
  styleUrl: './whitelist-admin-page.component.css',
})
export class WhitelistAdminPageComponent {
  protected readonly permissions = inject(PermissionsService);
  private readonly i18n = inject(I18nPort);
  protected readonly roleOptions = computed(() => {
    this.i18n.lang();
    if (!this.permissions.can('manageWhitelist')) return [];
    return ROLE_OPTIONS.filter(
      option => option.value !== 'ADMIN' || this.permissions.can('createUsers'),
    ).map(option => ({
      ...option,
      label: this.i18n.t(`navbar.roles.${option.value}`),
    }));
  });
  protected readonly roleFilterOptions = ROLE_FILTER_OPTIONS;
  protected readonly breadcrumb = BREADCRUMB;
  private readonly router = inject(Router);
  private readonly adminService = inject(AdminUsersService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private entriesRequest?: Subscription;
  /** A deadline rejection is authoritative even before the scheduler updates stored status. */
  private readonly confirmedExpiredIds = new Set<string>();

  protected readonly requests = signal<WhitelistRequest[] | null | undefined>(undefined);
  protected readonly processingId = signal<string | null>(null);
  protected readonly rejectionReasons = signal<Record<string, string>>({});
  protected readonly directEmail = signal('');
  protected readonly directRole = signal<WhitelistableRole>('PROFESSOR');
  protected readonly adding = signal(false);
  protected readonly entries = signal<WhitelistEntry[] | null | undefined>(undefined);
  protected readonly removingId = signal<string | null>(null);
  protected readonly page = signal(0);
  protected readonly pageSize = 10;
  protected readonly totalElements = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly entriesLoading = signal(false);
  protected readonly entriesError = signal('');
  private readonly canNavigate = computed(
    () => !this.entriesLoading() && this.entries() != null && !this.adding() && !this.removingId(),
  );
  protected readonly canPrevious = computed(() => this.canNavigate() && this.page() > 0);
  protected readonly canNext = computed(
    () => this.canNavigate() && this.page() < this.totalPages() - 1,
  );

  protected readonly tab = signal<AccessTab>('pending');
  protected readonly rejectingId = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly roleFilter = signal('');
  protected readonly admins = signal<AdminUser[] | null | undefined>(undefined);

  /** Search and role filter apply to the page of entries already loaded. */
  protected readonly visibleEntries = computed(() => {
    const term = this.search().trim().toLowerCase();
    const role = this.roleFilter();
    return (this.entries() ?? []).filter(
      entry =>
        (!role || entry.role === role) && (!term || entry.email.toLowerCase().includes(term)),
    );
  });

  protected readonly activeAdmins = computed(
    () => (this.admins() ?? []).filter(admin => admin.accountStatus === 'ACTIVE').length,
  );

  protected readonly tabs = computed<GenericTabItem[]>(() => [
    { id: 'pending', label: 'Pendientes', icon: 'clock', count: this.pending().length },
    { id: 'enabled', label: 'Habilitados', icon: 'check' },
    { id: 'admins', label: 'Administradores', icon: 'lock' },
  ]);

  protected readonly pending = computed(
    () => this.requests()?.filter(r => r.status === 'PENDING') ?? [],
  );
  protected readonly resolved = computed(
    () => this.requests()?.filter(r => r.status !== 'PENDING') ?? [],
  );

  constructor() {
    this.load();
    this.loadEntries();
  }

  protected selectTab(id: string): void {
    this.tab.set(id as AccessTab);
    if (id === 'admins' && this.admins() === undefined) this.loadAdmins();
  }

  protected onBreadcrumb(id: string): void {
    if (id === 'backoffice') void this.router.navigateByUrl('/admin');
  }

  protected loadAdmins(): void {
    this.admins.set(undefined);
    this.adminService
      .listUsers()
      .pipe(
        map(users => users.filter(user => user.role === 'ADMIN')),
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(list => this.admins.set(list));
  }

  /** First click opens the reason box; the rejection itself is confirmed from it. */
  protected toggleReject(request: WhitelistRequest): void {
    this.rejectingId.update(current => (current === request.id ? null : request.id));
  }

  protected addDirect(email: string): void {
    const value = email.trim();
    if (
      !this.permissions.can('manageWhitelist') ||
      (this.directRole() === 'ADMIN' && !this.permissions.can('createUsers'))
    ) {
      this.toast.error(this.i18n.t('admin.whitelist.errors.roleDenied'));
      return;
    }
    if (!value) {
      this.toast.error('Ingresá un email');
      return;
    }
    if (this.adding()) return;
    this.adding.set(true);
    this.adminService
      .addEmailToWhitelist({ email: value, role: this.directRole() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.adding.set(false);
          this.directEmail.set('');
          this.toast.success(this.i18n.t('admin.whitelist.invitationCreated'));
          this.page.set(0);
          this.loadEntries();
        },
        error: (error: unknown) => {
          this.adding.set(false);
          this.toast.error(this.invitationError(error));
        },
      });
  }

  private invitationError(error: unknown): string {
    const registered = this.registeredAccountMessage(error);
    if (registered) return registered;
    const slug = error instanceof ApiError ? error.slug : null;
    if (slug === 'email-not-whitelisted') {
      return this.i18n.t('admin.whitelist.errors.institutional');
    }
    if (slug === 'duplicate-email') {
      return this.i18n.t('admin.whitelist.errors.duplicate');
    }
    if (slug === 'validation') {
      return this.i18n.t('admin.whitelist.errors.validation');
    }
    if (slug === 'access-denied') {
      return this.i18n.t('admin.whitelist.errors.roleDenied');
    }
    return this.i18n.t('admin.whitelist.errors.invitationCreate');
  }

  private registeredAccountMessage(error: unknown): string | null {
    if (!(error instanceof ApiError)) return null;
    if (error.slug === 'already-registered') {
      return this.i18n.t('admin.whitelist.errors.alreadyRegistered');
    }
    if (error.slug === 'already-registered-other-role') {
      const role = error.problem.currentRole ?? '';
      const roleName = role ? this.i18n.t(`navbar.roles.${role}`) : '';
      return this.i18n.t('admin.whitelist.errors.alreadyRegisteredOtherRole', { role: roleName });
    }
    return null;
  }

  protected setDirectRole(role: string): void {
    if (role === 'ADMIN' || role === 'GESTOR' || role === 'PROFESSOR') {
      this.directRole.set(role);
    }
  }

  protected resendInvitation(entry: WhitelistEntry): void {
    const invitation = entry.invitation;
    if (invitation?.state !== 'EXPIRED' || this.adding()) return;
    this.adding.set(true);
    this.adminService
      .resendStaffInvitation(invitation.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.adding.set(false);
          this.toast.success(this.i18n.t('admin.whitelist.resendGeneric'));
          this.loadEntries();
        },
        error: () => {
          this.adding.set(false);
          this.toast.success(this.i18n.t('admin.whitelist.resendGeneric'));
        },
      });
  }

  protected invitationStateLabel(
    state: NonNullable<WhitelistEntry['invitation']>['state'],
  ): string {
    return this.i18n.t(`admin.whitelist.invitationStates.${state}`);
  }

  protected removeEntry(entry: WhitelistEntry): void {
    if (this.removingId()) return;
    this.removingId.set(entry.id);
    this.adminService
      .removeWhitelistEntry(entry.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.removingId.set(null);
          this.toast.success('Email quitado de la lista blanca');
          if (this.entries()?.length === 1 && this.page() > 0) {
            this.page.update(page => page - 1);
          }
          this.loadEntries();
        },
        error: () => {
          this.removingId.set(null);
          this.toast.error('No pudimos quitar el email');
        },
      });
  }

  protected previousPage(): void {
    if (!this.canPrevious()) return;
    this.loadEntries(true, false, this.page() - 1);
  }

  protected nextPage(): void {
    if (!this.canNext()) return;
    this.loadEntries(true, false, this.page() + 1);
  }

  protected retryEntries(): void {
    if (!this.entriesLoading()) this.loadEntries();
  }

  private loadEntries(
    showLoading = true,
    preserveScroll = false,
    requestedPage = this.page(),
  ): void {
    this.entriesRequest?.unsubscribe();
    const scrollPosition = preserveScroll ? window.scrollY : null;
    this.entriesLoading.set(true);
    this.entriesError.set('');
    if (showLoading) this.entries.set(undefined);
    this.entriesRequest = this.adminService
      .listWhitelist(requestedPage, this.pageSize)
      .pipe(
        catchError((error: unknown) => {
          const problem = whitelistProblem(error);
          if (requestedPage > 0 && problem?.type.endsWith('/validation')) {
            this.page.set(0);
            this.toast.info('The whitelist changed. Reloading the first page.');
            return this.adminService
              .listWhitelist(0, this.pageSize)
              .pipe(catchError((fallbackError: unknown) => this.entriesFailure(fallbackError)));
          }
          return this.entriesFailure(error);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(response => {
        this.entriesLoading.set(false);
        this.entries.set(response?.content ?? null);
        if (response) {
          this.page.set(response.page);
          this.totalElements.set(response.totalElements);
          this.totalPages.set(response.totalPages);
        }
        if (scrollPosition !== null) this.restoreScrollPosition(scrollPosition);
      });
  }

  private entriesFailure(error: unknown): Observable<null> {
    this.entriesError.set(whitelistProblem(error)?.detail ?? 'Please retry loading the whitelist.');
    return of(null);
  }

  setRejectionReason(id: string, value: string): void {
    this.rejectionReasons.update(m => ({ ...m, [id]: value }));
  }

  protected statusLabel(status: WhitelistRequest['status']): string {
    return STATUS_LABELS[status];
  }

  protected approve(request: WhitelistRequest): void {
    this.review(request, { approve: true });
  }

  protected reject(request: WhitelistRequest): void {
    const reason = (this.rejectionReasons()[request.id] ?? '').trim();
    if (!reason) {
      this.toast.error('El rechazo exige un motivo');
      return;
    }
    this.review(request, { approve: false, rejectionReason: reason });
  }

  private review(request: WhitelistRequest, body: ReviewWhitelistRequest): void {
    if (this.processingId() || request.status !== 'PENDING') return;
    this.processingId.set(request.id);
    this.adminService
      .reviewWhitelistRequest(request.id, body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const scrollPosition = window.scrollY;
          this.processingId.set(null);
          this.toast.success(body.approve ? 'Solicitud aprobada' : 'Solicitud rechazada');
          this.setRejectionReason(request.id, '');
          this.rejectingId.set(null);
          this.requests.update(
            current =>
              current?.map(item =>
                item.id === request.id
                  ? {
                      ...item,
                      status: body.approve ? 'APPROVED' : 'REJECTED',
                      rejectionReason: body.approve ? undefined : body.rejectionReason,
                    }
                  : item,
              ) ?? current,
          );
          this.restoreScrollPosition(scrollPosition);
          if (body.approve) {
            this.page.set(0);
            this.loadEntries(false, true);
          }
        },
        error: (error: unknown) => {
          this.processingId.set(null);
          const registered = this.registeredAccountMessage(error);
          if (registered) {
            this.toast.error(registered);
            return;
          }
          if (error instanceof ApiError && error.slug === 'whitelist-request-expired') {
            this.confirmedExpiredIds.add(request.id);
            this.setRejectionReason(request.id, '');
            this.toast.error('La solicitud venció y ya no puede aprobarse ni rechazarse.');
            this.load();
            return;
          }
          this.toast.error('No pudimos actualizar la solicitud');
        },
      });
  }

  private restoreScrollPosition(scrollPosition: number): void {
    requestAnimationFrame(() => {
      if (!this.destroyRef.destroyed) window.scrollTo(0, scrollPosition);
    });
  }

  private load(): void {
    this.requests.set(undefined);
    this.adminService
      .listWhitelistRequests()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(list =>
        this.requests.set(
          list?.map(request =>
            request.status === 'PENDING' && this.confirmedExpiredIds.has(request.id)
              ? { ...request, status: 'EXPIRED' }
              : request,
          ) ?? null,
        ),
      );
  }
}
