import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, Observable, of, Subscription } from 'rxjs';
import { AdminUsersService } from '../../data-access/admin-users.service';
import { ToastService } from '../../../../core/services/toast.service';
import { TPipe } from '../../../../core/i18n';
import { RoleLabelPipe } from '../../../../core/utils/role-label.pipe';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import {
  ReviewWhitelistRequest,
  WhitelistableRole,
  WhitelistEntry,
  WhitelistRequest,
} from '../../data-access/admin-users.model';
import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericEmptyState,
  GenericModal,
  GenericPagination,
  GenericSearchField,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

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

/** The back answers a repeated email with the `duplicate-email` problem type. */
function isDuplicateEmail(error: unknown): boolean {
  if (error instanceof ApiError && error.slug === 'duplicate-email') return true;
  return whitelistProblem(error)?.type.endsWith('/duplicate-email') ?? false;
}

type WhitelistView = 'enabled' | 'pending' | 'done';

const STATUS_LABELS: Record<WhitelistRequest['status'], string> = {
  PENDING: 'Pendiente',
  APPROVED: 'Aprobada',
  REJECTED: 'Rechazada',
  EXPIRED: 'Vencida',
};

/** Rows the whitelist endpoint returns for a search: its page size maximum. */
const SEARCH_POOL_SIZE = 100;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SKELETON_ROWS: readonly number[] = [0, 1, 2, 3, 4];

@Component({
  selector: 'app-whitelist-admin-page',
  standalone: true,
  imports: [
    DatePipe,
    RoleLabelPipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericEmptyState,
    GenericModal,
    GenericPagination,
    GenericSearchField,
    GenericSegmented,
    GenericSkeleton,
    GenericTextarea,
    GenericTitle,
    OverlayFocusDirective,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './whitelist-admin-page.component.html',
  styleUrl: './whitelist-admin-page.component.css',
})
export class WhitelistAdminPageComponent {
  private readonly adminService = inject(AdminUsersService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private entriesRequest?: Subscription;
  private poolRequest?: Subscription;
  /** A deadline rejection is authoritative even before the scheduler updates stored status. */
  private readonly confirmedExpiredIds = new Set<string>();
  /** The first view follows what needs attention; later it follows the user. */
  private initialViewChosen = false;
  /** Where focus goes back to when a dialog closes. */
  private dialogTrigger: HTMLElement | null = null;

  protected readonly skeletonRows = SKELETON_ROWS;
  protected readonly pageSize = 8;
  protected readonly poolSize = SEARCH_POOL_SIZE;

  protected readonly view = signal<WhitelistView>('enabled');
  protected readonly query = signal('');

  protected readonly requests = signal<WhitelistRequest[] | null | undefined>(undefined);
  protected readonly processingId = signal<string | null>(null);
  protected readonly rejectTarget = signal<WhitelistRequest | null>(null);
  protected readonly rejectReason = signal('');
  protected readonly rejectError = signal('');

  protected readonly entries = signal<WhitelistEntry[] | null | undefined>(undefined);
  protected readonly page = signal(0);
  protected readonly totalElements = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly entriesLoading = signal(false);
  protected readonly entriesError = signal('');
  protected readonly adding = signal<WhitelistableRole | null>(null);
  protected readonly removingId = signal<string | null>(null);
  protected readonly removeTarget = signal<WhitelistEntry | null>(null);

  /** First `poolSize` entries, loaded once per search and filtered on the client. */
  protected readonly pool = signal<WhitelistEntry[] | null | undefined>(undefined);
  protected readonly poolTotal = signal(0);

  protected readonly searching = computed(() => this.query().trim() !== '');
  private readonly term = computed(() => this.query().trim().toLowerCase());

  protected readonly pending = computed(
    () => this.requests()?.filter(r => r.status === 'PENDING') ?? [],
  );
  protected readonly resolved = computed(
    () => this.requests()?.filter(r => r.status !== 'PENDING') ?? [],
  );

  protected readonly viewOptions = computed<GenericSegmentedOption[]>(() => [
    {
      value: 'enabled',
      label: 'Habilitados',
      count: this.entries() ? this.totalElements() : undefined,
    },
    {
      value: 'pending',
      label: 'Pendientes',
      count: this.requests() ? this.pending().length : undefined,
    },
    {
      value: 'done',
      label: 'Finalizadas',
      count: this.requests() ? this.resolved().length : undefined,
    },
  ]);

  protected readonly visiblePending = computed(() =>
    this.pending().filter(request => this.matches(request.email)),
  );
  protected readonly visibleResolved = computed(() =>
    this.resolved().filter(request => this.matches(request.email)),
  );

  /** Rows of the enabled view: the page being shown, or the search pool filtered by the field. */
  protected readonly visibleEntries = computed(() => {
    const list = this.searching() ? this.pool() : this.entries();
    return (list ?? []).filter(entry => this.matches(entry.email));
  });

  /** Loading, failed or ready, for whichever list the enabled view is reading. */
  protected readonly enabledState = computed<'loading' | 'error' | 'ready'>(() => {
    const list = this.searching() ? this.pool() : this.entries();
    if (list === undefined) return 'loading';
    return list === null ? 'error' : 'ready';
  });

  /** A complete, unknown email typed in the field can be enabled straight away. */
  protected readonly proposedEmail = computed(() => {
    const email = this.query().trim();
    if (!EMAIL_PATTERN.test(email)) return null;
    const known = this.pool() ?? this.entries() ?? [];
    if (this.pool() === undefined && this.searching()) return null;
    return known.some(entry => entry.email.toLowerCase() === email.toLowerCase()) ? null : email;
  });

  protected readonly showPager = computed(
    () =>
      this.view() === 'enabled' && !this.searching() && !!this.entries() && this.totalPages() > 1,
  );
  protected readonly rangeFrom = computed(() =>
    this.totalElements() ? this.page() * this.pageSize + 1 : 0,
  );
  protected readonly rangeTo = computed(() =>
    Math.min(this.totalElements(), (this.page() + 1) * this.pageSize),
  );

  constructor() {
    this.load();
    this.loadEntries();
  }

  private matches(email: string): boolean {
    return !this.term() || email.toLowerCase().includes(this.term());
  }

  protected setView(value: string): void {
    this.initialViewChosen = true;
    this.view.set(value as WhitelistView);
  }

  protected onQueryChange(value: string): void {
    this.query.set(value);
    if (this.searching() && this.pool() === undefined && !this.poolRequest) this.loadPool();
  }

  protected addDirect(email: string, role: WhitelistableRole): void {
    const value = email.trim();
    if (!value || this.adding()) return;
    this.adding.set(role);
    this.adminService
      .addEmailToWhitelist({ email: value, role })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.adding.set(null);
          this.query.set('');
          this.toast.success('Email habilitado en la lista blanca');
          this.page.set(0);
          this.invalidatePool();
          this.loadEntries();
        },
        error: (error: unknown) => {
          this.adding.set(null);
          this.toast.error(
            isDuplicateEmail(error)
              ? 'Ese email ya está habilitado.'
              : 'No pudimos habilitar el email',
          );
        },
      });
  }

  protected askRemove(entry: WhitelistEntry, event: Event): void {
    this.rememberTrigger(event);
    this.removeTarget.set(entry);
  }

  protected cancelRemove(): void {
    this.removeTarget.set(null);
    this.restoreFocus();
  }

  protected confirmRemove(): void {
    const entry = this.removeTarget();
    this.removeTarget.set(null);
    if (entry) this.removeEntry(entry);
  }

  private removeEntry(entry: WhitelistEntry): void {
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
          this.invalidatePool();
          this.loadEntries();
        },
        error: () => {
          this.removingId.set(null);
          this.toast.error('No pudimos quitar el email');
        },
      });
  }

  /** Moves to a page of the whitelist; ignored while another request is in flight or out of range. */
  protected goToPage(target: number): void {
    if (this.entriesLoading() || this.entries() == null) return;
    if (target < 0 || target >= this.totalPages() || target === this.page()) return;
    this.loadEntries(true, false, target);
  }

  protected retryEntries(): void {
    if (!this.entriesLoading()) this.loadEntries();
  }

  protected retryPool(): void {
    this.loadPool();
  }

  protected retryRequests(): void {
    this.load();
  }

  private invalidatePool(): void {
    this.poolRequest?.unsubscribe();
    this.poolRequest = undefined;
    this.pool.set(undefined);
    if (this.searching()) this.loadPool();
  }

  private loadPool(): void {
    this.poolRequest?.unsubscribe();
    this.pool.set(undefined);
    this.poolRequest = this.adminService
      .listWhitelist(0, SEARCH_POOL_SIZE)
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(response => {
        this.poolRequest = undefined;
        this.pool.set(response?.content ?? null);
        this.poolTotal.set(response?.totalElements ?? 0);
      });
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
            this.toast.info('La lista cambió. Volvimos a la primera página.');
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
    this.entriesError.set(whitelistProblem(error)?.detail ?? 'Reintentá cargar la lista.');
    return of(null);
  }

  protected statusLabel(status: WhitelistRequest['status']): string {
    return STATUS_LABELS[status];
  }

  protected approve(request: WhitelistRequest): void {
    this.review(request, { approve: true });
  }

  protected askReject(request: WhitelistRequest, event: Event): void {
    this.rememberTrigger(event);
    this.rejectReason.set('');
    this.rejectError.set('');
    this.rejectTarget.set(request);
  }

  protected closeReject(): void {
    this.rejectTarget.set(null);
    this.restoreFocus();
  }

  protected onRejectReason(value: string): void {
    this.rejectReason.set(value);
    if (value.trim()) this.rejectError.set('');
  }

  protected confirmReject(): void {
    const request = this.rejectTarget();
    if (!request) return;
    const reason = this.rejectReason().trim();
    if (!reason) {
      this.rejectError.set('Escribí el motivo del rechazo.');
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
          this.rejectTarget.set(null);
          this.rejectReason.set('');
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
          if (this.view() === 'pending' && this.pending().length === 0) this.view.set('enabled');
          this.restoreScrollPosition(scrollPosition);
          if (body.approve) {
            this.page.set(0);
            this.invalidatePool();
            this.loadEntries(false, true);
          }
        },
        error: (error: unknown) => {
          this.processingId.set(null);
          if (error instanceof ApiError && error.slug === 'whitelist-request-expired') {
            this.confirmedExpiredIds.add(request.id);
            this.rejectTarget.set(null);
            this.rejectReason.set('');
            this.toast.error('La solicitud venció y ya no puede aprobarse ni rechazarse.');
            this.load();
            return;
          }
          this.toast.error('No pudimos actualizar la solicitud');
        },
      });
  }

  private rememberTrigger(event: Event): void {
    const host = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    this.dialogTrigger = host?.querySelector('button') ?? host;
  }

  private restoreFocus(): void {
    const trigger = this.dialogTrigger;
    this.dialogTrigger = null;
    queueMicrotask(() => {
      if (trigger?.isConnected) trigger.focus();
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
      .subscribe(list => {
        const next =
          list?.map(request =>
            request.status === 'PENDING' && this.confirmedExpiredIds.has(request.id)
              ? { ...request, status: 'EXPIRED' as const }
              : request,
          ) ?? null;
        this.requests.set(next);
        if (!this.initialViewChosen && next) {
          this.initialViewChosen = true;
          if (next.some(request => request.status === 'PENDING')) this.view.set('pending');
        }
      });
  }
}
