import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericDrawer,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericSpinner,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { ApiError } from '../../../../core/models/problem-details.model';
import { UserLookupService } from '../../../admin/data-access/user-lookup.service';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';

import { challengeErrorStatus } from '../../data-access/challenge-error-message';
import { ChallengeMarketplaceCopyService } from '../../data-access/challenge-marketplace-copy.service';
import { ChallengeMarketplaceService } from '../../data-access/challenge-marketplace.service';
import {
  MARKETPLACE_DIFFICULTIES,
  MarketplaceChallenge,
  MarketplaceDifficultyFilter,
  MarketplacePage,
} from '../../types/challenge-marketplace';
import {
  CopyFlowPhase,
  CopyFlowState,
  CopyOperation,
} from '../../types/challenge-marketplace-copy';
import { ChallengeMarketplaceCardComponent } from '../../ui/challenge-marketplace-card/challenge-marketplace-card.component';
import { ChallengeMarketplacePreviewComponent } from '../../ui/challenge-marketplace-preview/challenge-marketplace-preview.component';
import {
  MarketplaceAuthor,
  distinctAuthorIds,
  resolveMarketplaceAuthor,
} from '../../utils/marketplace-author.util';
import { CHALLENGES_HELP_TOPICS } from '../../help-topics';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import {
  buildPageSizeOptions,
  persistPageSize,
  readPersistedPageSize,
} from '../../../../core/utils/persisted-page-size.util';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../../core/utils/persisted-view-mode.util';

/** `localStorage` key of the cards/list preference of this screen (list-views skill). */
export const MARKETPLACE_VIEW_KEY = 'tpi.view.challenges.marketplace';

/** `localStorage` key of the page size preference of this screen. */
export const MARKETPLACE_PAGE_SIZE_KEY = 'tpi.challenges.marketplace.pageSize';

/** Page size of the marketplace catalog; the engine accepts up to 100. */
export const MARKETPLACE_PAGE_SIZE = 12;

/** Search debounce, so typing a title does not send one request per keystroke. */
export const MARKETPLACE_SEARCH_DEBOUNCE_MS = 350;

/**
 * Preview failure map, keyed by the status of either error shape: problem responses
 * arrive as `ApiError` (the global `authInterceptor` replaces the `HttpErrorResponse`),
 * raw ones as `HttpErrorResponse`. Session 401s are also redirected to /login by the
 * interceptor; the 401 entry keeps them definitive (no retry) instead of generic.
 */
const PREVIEW_ERRORS: Record<number, string> = {
  401: 'forbidden',
  403: 'forbidden',
  404: 'gone',
  409: 'noContent',
  500: 'unavailable',
  502: 'unavailable',
  503: 'unavailable',
  504: 'unavailable',
};

const COPY_ERROR_REASONS: Readonly<Record<string, string>> = {
  COPY_FORBIDDEN: 'forbidden',
  FORBIDDEN: 'forbidden',
  UNAUTHENTICATED: 'forbidden',
  COPY_NOT_FOUND: 'notFound',
  NOT_FOUND: 'notFound',
  MARKETPLACE_COPY_NOT_FOUND: 'notFound',
  THEORETICAL_COPY_ORIGIN_INVALID: 'notFound',
  COPY_CONFLICT: 'conflict',
  MARKETPLACE_COPY_KEY_CONFLICT: 'conflict',
  MARKETPLACE_COPY_INCONSISTENT_PUBLICATION: 'conflict',
  MARKETPLACE_COPY_NOT_SUPPORTED: 'conflict',
  THEORETICAL_COPY_CONFLICT: 'conflict',
  COPY_UNAVAILABLE: 'unavailable',
  SERVICE_UNAVAILABLE: 'unavailable',
};

/** Pause between polls of a pending copy operation (G09-HU46, slice F3). */
export const MARKETPLACE_COPY_POLL_MS = 1500;

/** Consecutive transient failures of a copy before it gives up (about 15 s at the poll pause). */
export const MARKETPLACE_COPY_MAX_TRANSIENT_FAILURES = 10;

/**
 * Professors' challenge marketplace catalog (G09-HU46, slice F1).
 *
 * Lists the theoretical challenges colleagues shared, newest first, with server-side
 * title and difficulty filters and explicit server pagination. The default layout is
 * `cards` (browsing content); the cards/list choice is remembered per screen.
 * Publishing and withdrawing are separate slices; preview is loaded on demand and
 * slice F3 adds the copy flow: one logical attempt per button click, polling the
 * operation until it finishes. Authors are shown by name (G09-HU41): the page asks
 * users-service for each distinct author of the loaded page and of the preview, once.
 */
@Component({
  selector: 'app-challenge-marketplace-page',
  imports: [
    AnnouncePaginationDirective,
    OverlayFocusDirective,
    TPipe,
    ChallengeMarketplaceCardComponent,
    ChallengeMarketplacePreviewComponent,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericDrawer,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericSpinner,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    GenericViewToggle,
    HelpHintComponent,
    RouterLink,
  ],
  // Scoped to the page: the names cache lives while the catalog is open.
  providers: [UserLookupService],
  templateUrl: './challenge-marketplace-page.component.html',
  styleUrl: './challenge-marketplace-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeMarketplacePageComponent {
  protected readonly help = CHALLENGES_HELP_TOPICS;

  private readonly service = inject(ChallengeMarketplaceService);
  private readonly router = inject(Router);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly i18n = inject(I18nPort);
  private readonly heading = viewChild<unknown, ElementRef<HTMLElement>>('heading', {
    read: ElementRef,
  });
  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly copyService = inject(ChallengeMarketplaceCopyService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly authors = inject(UserLookupService);
  private copyTimer: ReturnType<typeof setTimeout> | undefined;
  /** Transient failures in a row of the attempt in flight; any answer from the engine resets it. */
  private transientFailures = 0;
  /** The attempt in flight, so giving up can keep its key. */
  private attempt: { challengeId: string; sharingId: string; key: string } | undefined;
  /**
   * The attempts that gave up with an ambiguous outcome, by challenge: the engine may have created
   * the copy. The next try of the same challenge replays its key, so it gets that operation, not a
   * second draft, even if other challenges were copied in between. An answer from the engine for
   * the challenge ends its entry.
   */
  private readonly abandoned = new Map<string, string>();

  /** Copy flow of the challenge being copied; only one attempt runs at a time. */
  readonly copyState = signal<CopyFlowState | undefined>(undefined);

  readonly pageSize = signal(
    readPersistedPageSize(MARKETPLACE_PAGE_SIZE_KEY, MARKETPLACE_PAGE_SIZE),
  );
  readonly pageSizeOptions = computed(() => buildPageSizeOptions([12, 24, 48], this.pageSize()));
  /** Zero-based server page. */
  readonly page = signal(0);
  /** Text the professor is typing in the search field. */
  readonly query = signal('');
  /** Title filter actually sent to the server, after the debounce. */
  readonly appliedTitle = signal('');
  readonly difficulty = signal<MarketplaceDifficultyFilter>('ALL');
  /** Cards by default; the professor's last choice survives later visits. */
  readonly viewMode = signal<ViewMode>(readPersistedViewMode(MARKETPLACE_VIEW_KEY, 'cards'));

  readonly resource = this.service.getMarketplaceResource(() => ({
    page: this.page(),
    size: this.pageSize(),
    title: this.appliedTitle(),
    difficulty: this.difficulty(),
  }));

  /** Active preview identity; undefined keeps the preview endpoint idle. */
  readonly previewId = signal<string | undefined>(undefined);
  /** Loaded only while the professor has selected a publication to preview. */
  readonly preview = this.service.getPreviewResource(() => this.previewId());
  readonly previewData = computed(() =>
    this.preview.hasValue() ? this.preview.value() : undefined,
  );
  readonly previewTitle = computed(
    () =>
      this.previewData()?.title ??
      this.items().find(item => item.id === this.previewId())?.title ??
      '',
  );

  readonly filterCriteria = computed(() => ({
    title: this.appliedTitle(),
    difficulty: this.difficulty(),
  }));

  /** Last page that loaded, so a refresh never blanks the list or the pager. Resets on filter changes. */
  readonly snapshot = linkedSignal({
    source: this.filterCriteria,
    computation: (): MarketplacePage | undefined => undefined,
  });
  readonly items = computed(() => this.snapshot()?.content ?? []);
  readonly hasFilters = computed(() => this.appliedTitle() !== '' || this.difficulty() !== 'ALL');

  readonly tableRows = computed<GenericTableRow[]>(() =>
    this.items().map(item => ({ id: item.id })),
  );
  private readonly itemMap = computed(() => new Map(this.items().map(item => [item.id, item])));
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return ['challenge', 'author', 'sharedAt', 'version', 'actions'].map(key => ({
      key,
      header: this.i18n.t('challengeMarketplace.columns.' + key),
    }));
  });
  readonly difficultyOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'ALL', label: this.i18n.t('challengeMarketplace.allDifficulties') },
      ...MARKETPLACE_DIFFICULTIES.map(value => ({ value, label: this.difficultyLabel(value) })),
    ];
  });
  readonly errorKey = computed(() =>
    challengeErrorStatus(this.resource.error()) === 403
      ? 'challengeMarketplace.forbidden'
      : 'challengeMarketplace.loadError',
  );
  readonly previewErrorKey = computed(() => {
    const status = challengeErrorStatus(this.preview.error());
    return 'challengeMarketplace.preview.errors.' + (PREVIEW_ERRORS[status] ?? 'generic');
  });
  /** Only transient failures offer retry; gone and missing-content states are definitive. */
  readonly previewCanRetry = computed(
    () => ![401, 403, 404, 409].includes(challengeErrorStatus(this.preview.error())),
  );

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.copyTimer));
    effect(() => {
      if (this.resource.hasValue() && !this.resource.error()) {
        this.snapshot.set(this.resource.value());
      }
    });
    // A new page or a reload gives failed lookups another chance.
    effect(() => {
      this.items();
      untracked(() => this.authors.retryFailed());
    });
    // Asks for the authors on screen; ids already asked for are skipped by the lookup.
    effect(() => {
      this.authors.request(
        distinctAuthorIds([
          ...this.items().map(item => item.authorId),
          this.previewData()?.authorId,
        ]),
      );
    });
    afterNextRender(() => this.heading()?.nativeElement.focus());
  }

  /** Domain item behind a table row. */
  itemFor(row: GenericTableRow): MarketplaceChallenge {
    return this.itemMap().get(String(row['id']))!;
  }

  /** How the author of one shared challenge stands so far: named, loading or unidentified. */
  authorFor(authorId: string): MarketplaceAuthor {
    return resolveMarketplaceAuthor(authorId, {
      users: this.authors.users(),
      unknown: this.authors.unknown(),
      failed: this.authors.failed(),
    });
  }

  /** Author text shown on cards, rows and the preview; never the raw id. */
  authorName(authorId: string): string {
    const author = this.authorFor(authorId);
    if (author.status === 'resolved') {
      return author.name;
    }
    const keys = {
      loading: 'challengeMarketplace.authorLoading',
      unavailable: 'challengeMarketplace.authorUnavailable',
      unidentified: 'challengeMarketplace.authorUnknown',
    } as const;
    return this.i18n.t(keys[author.status]);
  }

  difficultyLabel(difficulty: string): string {
    return (MARKETPLACE_DIFFICULTIES as readonly string[]).includes(difficulty)
      ? this.i18n.t('challengeMarketplace.difficulties.' + difficulty)
      : this.i18n.t('challengeMarketplace.unavailable');
  }

  /** Publication date in the active language; an unparsable value shows a dash. */
  sharedAtText(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : this.regionalFormat.date(value);
  }

  /** Debounces the title search and restarts from the first page once it is applied. */
  onQueryChange(value: string): void {
    this.query.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.applySearch(), MARKETPLACE_SEARCH_DEBOUNCE_MS);
  }

  /** Applies the typed title right away (Enter, clear button or the debounce). */
  applySearch(): void {
    clearTimeout(this.searchTimer);
    const title = this.query().trim();
    if (title === this.appliedTitle()) {
      return;
    }
    this.appliedTitle.set(title);
    this.page.set(0);
  }

  onDifficultyChange(value: string): void {
    const difficulty = isDifficultyFilter(value) ? value : 'ALL';
    if (difficulty === this.difficulty()) {
      return;
    }
    this.difficulty.set(difficulty);
    this.page.set(0);
  }

  clearFilters(): void {
    clearTimeout(this.searchTimer);
    this.query.set('');
    this.appliedTitle.set('');
    this.difficulty.set('ALL');
    this.page.set(0);
  }

  /** Moves to another server page; ignores out-of-range pages. */
  changePage(page: number): void {
    const snapshot = this.snapshot();
    if (!snapshot || !Number.isInteger(page) || page < 0 || page >= snapshot.totalPages) {
      return;
    }
    this.page.set(page);
    this.heading()?.nativeElement.focus({ preventScroll: true });
  }

  /** Changes page size, remembers the choice, and restarts on the first page. */
  changePageSize(size: number): void {
    if (!Number.isInteger(size) || size <= 0) return;
    this.pageSize.set(size);
    persistPageSize(MARKETPLACE_PAGE_SIZE_KEY, size);
    this.page.set(0);
  }

  /** Switching the layout keeps the filters, the page and the loaded data. */
  setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    persistViewMode(MARKETPLACE_VIEW_KEY, mode);
  }

  /** A copy is on its way: the others wait, since only one runs at a time. */
  readonly copyInFlight = computed(() => {
    const phase = this.copyState()?.phase;
    return phase === 'requesting' || phase === 'pending';
  });

  /** Copy phase of one challenge; every other card stays idle. */
  phaseFor(challengeId: string): CopyFlowPhase {
    const state = this.copyState();
    return state?.challengeId === challengeId ? state.phase : 'idle';
  }

  /**
   * Starts one logical copy attempt. Each click generates a fresh idempotency key, so a deliberate
   * new attempt never replays an old operation (G09-HU46); the one exception is a challenge whose
   * last attempt gave up without an answer, which replays its key so it cannot create two drafts.
   */
  copyChallenge(item: MarketplaceChallenge): void {
    const phase = this.copyState()?.phase;
    if (phase === 'requesting' || phase === 'pending') {
      return;
    }
    clearTimeout(this.copyTimer);
    const replay = this.abandoned.get(item.id);
    this.transientFailures = 0;
    const key = replay ?? crypto.randomUUID();
    this.attempt = { challengeId: item.id, sharingId: item.sharingId, key };
    this.copyState.set({ challengeId: item.id, phase: 'requesting' });
    this.sendCopyRequest(item.id, item.sharingId, key);
  }

  /**
   * Sends one logical attempt. An ambiguous outcome (timeout, network drop or 5xx)
   * must not start a new attempt: the same key is replayed, so the engine returns
   * the very same operation instead of creating a second one. Only a definitive
   * rejection ends the attempt and lets the professor start a fresh one.
   */
  private sendCopyRequest(challengeId: string, sharingId: string, idempotencyKey: string): void {
    this.copyService
      .requestCopy(challengeId, sharingId, idempotencyKey)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: operation => this.applyOperation(challengeId, operation),
        error: (error: unknown) => {
          if (isTransientCopyError(error)) {
            if (this.countTransientFailure()) {
              this.schedulePostRetry(challengeId, sharingId, idempotencyKey);
            }
          } else {
            this.failCopy(challengeId, error);
          }
        },
      });
  }

  /** Replays the same key after the pause; the engine recovers the same operation. */
  private schedulePostRetry(challengeId: string, sharingId: string, idempotencyKey: string): void {
    clearTimeout(this.copyTimer);
    this.copyTimer = setTimeout(() => {
      if (this.copyState()?.phase !== 'requesting') {
        return;
      }
      this.sendCopyRequest(challengeId, sharingId, idempotencyKey);
    }, MARKETPLACE_COPY_POLL_MS);
  }

  /** Moves the flow to the state the engine reported, polling while pending. */
  private applyOperation(challengeId: string, operation: CopyOperation): void {
    this.transientFailures = 0;
    this.abandoned.delete(challengeId);
    if (operation.status === 'COMPLETED') {
      clearTimeout(this.copyTimer);
      this.copyState.set({
        challengeId,
        phase: 'completed',
        operationId: operation.operationId,
        copyChallengeId: operation.challengeId,
      });
      return;
    }
    if (operation.status === 'FAILED') {
      clearTimeout(this.copyTimer);
      this.copyState.set({
        challengeId,
        phase: 'failed',
        operationId: operation.operationId,
        errorCode: operation.errorCode ?? 'COPY_FAILED',
      });
      return;
    }
    this.copyState.set({ challengeId, phase: 'pending', operationId: operation.operationId });
    this.schedulePoll(operation.operationId);
  }

  /** Asks for the operation again after the pause; the engine keeps it pending until it settles. */
  private schedulePoll(operationId: string): void {
    clearTimeout(this.copyTimer);
    this.copyTimer = setTimeout(() => {
      if (this.copyState()?.phase !== 'pending') {
        return;
      }
      this.copyService
        .getOperation(operationId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: operation => {
            const current = this.copyState();
            if (current?.phase === 'pending') {
              this.applyOperation(current.challengeId, operation);
            }
          },
          error: (error: unknown) => {
            // A transient failure must not end the attempt: the operation keeps
            // running on the engine, so the same one is queried again.
            const current = this.copyState();
            if (current?.phase !== 'pending') {
              return;
            }
            if (isTransientCopyError(error)) {
              if (this.countTransientFailure()) {
                this.schedulePoll(operationId);
              }
            } else {
              this.failCopy(current.challengeId, error);
            }
          },
        });
    }, MARKETPLACE_COPY_POLL_MS);
  }

  /**
   * Counts one more transient failure in a row.
   *
   * @returns true while the attempt may go on; false once it gave up, which ends the flow as
   *   unavailable and unblocks the other copies. The key is kept for the next try.
   */
  private countTransientFailure(): boolean {
    this.transientFailures++;
    if (this.transientFailures < MARKETPLACE_COPY_MAX_TRANSIENT_FAILURES) {
      return true;
    }
    clearTimeout(this.copyTimer);
    const current = this.attempt;
    if (current) {
      this.abandoned.set(current.challengeId, current.key);
      this.copyState.set({
        challengeId: current.challengeId,
        phase: 'failed',
        errorCode: 'COPY_UNAVAILABLE',
      });
    }
    return false;
  }

  /** Ends the flow with a functional reason, never an HTTP-code placeholder. */
  private failCopy(challengeId: string, error: unknown): void {
    clearTimeout(this.copyTimer);
    this.abandoned.delete(challengeId);
    const status = challengeErrorStatus(error);
    const fallback =
      status === 401 || status === 403
        ? 'COPY_FORBIDDEN'
        : status === 404
          ? 'COPY_NOT_FOUND'
          : status === 409
            ? 'COPY_CONFLICT'
            : status >= 500
              ? 'COPY_UNAVAILABLE'
              : 'COPY_FAILED';
    const code = readProblemCode(problemBody(error));
    const errorCode =
      code && (code in COPY_ERROR_REASONS || code.startsWith('THEORETICAL_COPY_'))
        ? code
        : fallback;
    this.copyState.set({ challengeId, phase: 'failed', errorCode });
  }

  /** Known contract reasons map to approved copy; unknown reasons stay generic. */
  readonly copyErrorKey = computed(() => {
    const code = this.copyState()?.errorCode ?? '';
    const reason =
      COPY_ERROR_REASONS[code] ??
      (code.startsWith('THEORETICAL_COPY_') ? 'unavailable' : 'generic');
    return 'challengeMarketplace.copy.' + reason;
  });

  /** Opens the read-only preview for the selected marketplace item. */
  openPreview(challenge: MarketplaceChallenge): void {
    this.previewId.set(challenge.id);
  }

  /** Closes the preview and cancels its reactive resource request. */
  closePreview(): void {
    this.previewId.set(undefined);
  }
}

/**
 * Whether a copy error left the outcome unknown (timeout, network drop or 5xx).
 * Definitive 4xx rejections are the only ones that end the logical attempt.
 */
function isTransientCopyError(error: unknown): boolean {
  // Status 0 is a dropped connection, a timeout or no HTTP answer: the outcome is still unknown.
  // A problem response arrives as `ApiError`, so its status must be read through it: treating it
  // as unknown would replay a definitive 4xx refusal forever.
  const status = challengeErrorStatus(error);
  return status === 0 || status >= 500;
}

/** Problem body of a failed request, whether the interceptor wrapped it in `ApiError` or not. */
function problemBody(error: unknown): unknown {
  if (error instanceof ApiError) {
    return error.problem;
  }
  return error instanceof HttpErrorResponse ? error.error : undefined;
}

/** Reads the stable `code` member of a problem+json body without trusting its shape. */
function readProblemCode(body: unknown): string | undefined {
  if (typeof body === 'object' && body !== null && 'code' in body) {
    const code = (body as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

function isDifficultyFilter(value: string): value is MarketplaceDifficultyFilter {
  return value === 'ALL' || (MARKETPLACE_DIFFICULTIES as readonly string[]).includes(value);
}
