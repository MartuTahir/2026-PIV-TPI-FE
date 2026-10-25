import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, Observable, of, Subscription } from 'rxjs';
import { AdminUsersService } from '../../data-access/admin-users.service';
import { ToastService } from '../../../../core/services/toast.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { userErrorMessage } from '../../../../core/http/user-error-message';
import { LocalDayPipe, LocalDateTimePipe } from '../../../../core/format/local-date.pipes';
import { RoleLabelPipe } from '../../../../core/utils/role-label.pipe';
import { ApiError } from '../../../../core/models/problem-details.model';
import { errorSlug } from '../../data-access/user-facing-error';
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
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/** The back answers a repeated email with the `duplicate-email` problem type. */
function isDuplicateEmail(error: unknown): boolean {
  return errorSlug(error) === 'duplicate-email';
}

type WhitelistView = 'enabled' | 'pending' | 'done';

/** Quiet time after the last keystroke before the backend is asked for the matching emails. */
export const SEARCH_DEBOUNCE_MS = 300;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SKELETON_ROWS: readonly number[] = [0, 1, 2, 3, 4];

@Component({
  selector: 'app-whitelist-admin-page',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    LocalDateTimePipe,
    LocalDayPipe,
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
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);
  private entriesRequest?: Subscription;
  private searchTimer?: ReturnType<typeof setTimeout>;
  /** A deadline rejection is authoritative even before the scheduler updates stored status. */
  private readonly confirmedExpiredIds = new Set<string>();
  /** The first view follows what needs attention; later it follows the user. */
  private initialViewChosen = false;
  /** Where focus goes back to when a dialog closes. */
  private dialogTrigger: HTMLElement | null = null;

  protected readonly skeletonRows = SKELETON_ROWS;
  protected readonly pageSize = 10;

  protected readonly view = signal<WhitelistView>('enabled');
  protected readonly query = signal('');

  protected readonly requests = signal<WhitelistRequest[] | null | undefined>(undefined);
  protected readonly requestsError = signal('');
  protected readonly processingId = signal<string | null>(null);
  protected readonly rejectTarget = signal<WhitelistRequest | null>(null);
  protected readonly rejectReason = signal('');
  private readonly rejectReasonMissing = signal(false);
  /** Reason error text; derived from the flag so it follows the language. */
  protected readonly rejectError = computed(() =>
    this.rejectReasonMissing() ? this.i18n.t('admin.whitelist.rejectModal.reasonRequired') : '',
  );

  protected readonly entries = signal<WhitelistEntry[] | null | undefined>(undefined);
  protected readonly page = signal(0);
  protected readonly totalElements = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly entriesLoading = signal(false);
  protected readonly entriesError = signal('');
  protected readonly adding = signal<WhitelistableRole | null>(null);
  protected readonly removingId = signal<string | null>(null);
  protected readonly removeTarget = signal<WhitelistEntry | null>(null);

  /**
   * The email search the enabled list was last asked with. It trails the field by the debounce,
   * and the backend filters the whole whitelist with it, so no entry is out of its reach.
   */
  private readonly searchedEmail = signal('');

  protected readonly searching = computed(() => this.query().trim() !== '');
  private readonly term = computed(() => this.query().trim().toLowerCase());

  protected readonly pending = computed(
    () => this.requests()?.filter(r => r.status === 'PENDING') ?? [],
  );
  protected readonly resolved = computed(
    () => this.requests()?.filter(r => r.status !== 'PENDING') ?? [],
  );

  protected readonly viewOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      {
        value: 'enabled',
        label: this.i18n.t('admin.whitelist.views.enabled'),
        count: this.entries() ? this.totalElements() : undefined,
      },
      {
        value: 'pending',
        label: this.i18n.t('admin.whitelist.views.pending'),
        count: this.requests() ? this.pending().length : undefined,
      },
      {
        value: 'done',
        label: this.i18n.t('admin.whitelist.views.done'),
        count: this.requests() ? this.resolved().length : undefined,
      },
    ];
  });

  protected readonly visiblePending = computed(() =>
    this.pending().filter(request => this.matches(request.email)),
  );
  protected readonly visibleResolved = computed(() =>
    this.resolved().filter(request => this.matches(request.email)),
  );

  /**
   * Rows of the enabled view: the backend page, already filtered by the last search. While the
   * debounce runs, the field also narrows that page on the client, as a visual refinement only.
   */
  protected readonly visibleEntries = computed(() =>
    (this.entries() ?? []).filter(entry => this.matches(entry.email)),
  );

  /** Loading, failed or ready, for the enabled list. */
  protected readonly enabledState = computed<'loading' | 'error' | 'ready'>(() => {
    const list = this.entries();
    if (list === undefined) return 'loading';
    return list === null ? 'error' : 'ready';
  });

  /**
   * A complete email can be enabled straight away only once the backend searched for that very
   * email and answered that it is not enabled. Its search is a contains over the whole whitelist,
   * so the exact email, if enabled, is among the results; when they span more than one page it
   * may sit on another one, so nothing is offered then.
   */
  protected readonly proposedEmail = computed(() => {
    const email = this.query().trim();
    if (!EMAIL_PATTERN.test(email)) return null;
    if (this.searchedEmail() !== email || this.entriesLoading()) return null;
    const entries = this.entries();
    if (!entries || this.totalPages() > 1) return null;
    const lower = email.toLowerCase();
    return entries.some(entry => entry.email.toLowerCase() === lower) ? null : email;
  });

  protected readonly showPager = computed(
    () => this.view() === 'enabled' && !!this.entries() && this.totalPages() > 1,
  );

  constructor() {
    this.load();
    this.loadEntries();
    this.destroyRef.onDestroy(() => clearTimeout(this.searchTimer));
  }

  private matches(email: string): boolean {
    return !this.term() || email.toLowerCase().includes(this.term());
  }

  protected setView(value: string): void {
    this.initialViewChosen = true;
    this.view.set(value as WhitelistView);
  }

  /**
   * The field filters the request lists at once and searches the whitelist on the backend after
   * a short pause; emptying it goes back to the full list straight away.
   */
  protected onQueryChange(value: string): void {
    this.query.set(value);
    clearTimeout(this.searchTimer);
    const email = value.trim();
    if (email === this.searchedEmail()) return;
    if (!email) {
      this.search('');
      return;
    }
    this.searchTimer = setTimeout(() => this.search(email), SEARCH_DEBOUNCE_MS);
  }

  /** Asks for the first page of the entries that match `email` (all of them when empty). */
  private search(email: string): void {
    this.searchTimer = undefined;
    this.searchedEmail.set(email);
    this.page.set(0);
    this.loadEntries(true, false, 0);
  }

  /** Empties the field and forgets the search, without loading anything yet. */
  private clearSearch(): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = undefined;
    this.query.set('');
    this.searchedEmail.set('');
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
          this.clearSearch();
          this.toast.success(this.i18n.t('admin.whitelist.toasts.added'));
          this.page.set(0);
          this.loadEntries();
        },
        error: (error: unknown) => {
          this.adding.set(null);
          this.toast.error(
            this.i18n.t(
              isDuplicateEmail(error)
                ? 'admin.whitelist.toasts.alreadyEnabled'
                : 'admin.whitelist.toasts.addFailed',
            ),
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
          this.toast.success(this.i18n.t('admin.whitelist.toasts.removed'));
          if (this.entries()?.length === 1 && this.page() > 0) {
            this.page.update(page => page - 1);
          }
          this.loadEntries();
        },
        error: () => {
          this.removingId.set(null);
          this.toast.error(this.i18n.t('admin.whitelist.toasts.removeFailed'));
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

  protected retryRequests(): void {
    this.load();
  }

  private loadEntries(
    showLoading = true,
    preserveScroll = false,
    requestedPage = this.page(),
  ): void {
    this.entriesRequest?.unsubscribe();
    const email = this.searchedEmail() || undefined;
    const scrollPosition = preserveScroll ? window.scrollY : null;
    this.entriesLoading.set(true);
    this.entriesError.set('');
    if (showLoading) this.entries.set(undefined);
    this.entriesRequest = this.adminService
      .listWhitelist(requestedPage, this.pageSize, email)
      .pipe(
        catchError((error: unknown) => {
          if (requestedPage > 0 && errorSlug(error) === 'validation') {
            this.page.set(0);
            this.toast.info(this.i18n.t('admin.whitelist.toasts.listChanged'));
            return this.adminService
              .listWhitelist(0, this.pageSize, email)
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
    this.entriesError.set(
      errorSlug(error) === 'validation'
        ? this.i18n.t('admin.whitelist.errors.listChanged')
        : userErrorMessage(error, this.i18n, this.i18n.t('admin.whitelist.errors.loadEntries')),
    );
    return of(null);
  }

  /** Label of a request status; an unknown status shows as it came instead of a raw key. */
  protected statusLabel(status: string): string {
    const key = `admin.whitelist.status.${status}`;
    return this.i18n.has(key) ? this.i18n.t(key) : status;
  }

  protected approve(request: WhitelistRequest): void {
    this.review(request, { approve: true });
  }

  protected askReject(request: WhitelistRequest, event: Event): void {
    this.rememberTrigger(event);
    this.rejectReason.set('');
    this.rejectReasonMissing.set(false);
    this.rejectTarget.set(request);
  }

  protected closeReject(): void {
    this.rejectTarget.set(null);
    this.restoreFocus();
  }

  protected onRejectReason(value: string): void {
    this.rejectReason.set(value);
    if (value.trim()) this.rejectReasonMissing.set(false);
  }

  protected confirmReject(): void {
    const request = this.rejectTarget();
    if (!request) return;
    const reason = this.rejectReason().trim();
    if (!reason) {
      this.rejectReasonMissing.set(true);
      this.toast.error(this.i18n.t('admin.whitelist.toasts.reasonRequired'));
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
          this.toast.success(
            this.i18n.t(
              body.approve ? 'admin.whitelist.toasts.approved' : 'admin.whitelist.toasts.rejected',
            ),
          );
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
            this.loadEntries(false, true);
          }
        },
        error: (error: unknown) => {
          this.processingId.set(null);
          if (error instanceof ApiError && error.slug === 'whitelist-request-expired') {
            this.confirmedExpiredIds.add(request.id);
            this.rejectTarget.set(null);
            this.rejectReason.set('');
            this.toast.error(this.i18n.t('admin.whitelist.toasts.requestExpired'));
            this.load();
            return;
          }
          this.toast.error(this.i18n.t('admin.whitelist.toasts.reviewFailed'));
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

  /**
   * Loads every request. A failure only says the service is off when the backend answers so
   * (`service-unavailable`); anything else gets its agreed text or the generic retry one.
   */
  private load(): void {
    this.requests.set(undefined);
    this.requestsError.set('');
    this.adminService
      .listWhitelistRequests()
      .pipe(
        catchError((error: unknown) => {
          this.requestsError.set(
            userErrorMessage(error, this.i18n, this.i18n.t('admin.whitelist.errors.loadEntries')),
          );
          return of(null);
        }),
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
