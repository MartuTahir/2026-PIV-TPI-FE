import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { Observable, catchError, finalize, map, of, switchMap, throwError } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericEmptyState,
  GenericPagination,
  GenericSkeleton,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  ChallengeStatistics,
  SandboxExecution,
  SandboxExecutionPage,
  SandboxExecutionQuery,
  SandboxExecutionStatus,
} from '../../../../core/models/sandbox-execution.model';
import { PAGE_SIZE } from '../../../../core/pagination';
import { ToastService } from '../../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { SearchableSelectOption } from '../../../../shared/ui/searchable-select/searchable-select.component';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { ChallengeTestsScopeService } from '../../data-access/challenge-tests-scope.service';
import { IdempotencyKeyStore } from '../../data-access/idempotency-key.store';
import { toSandboxExecutionError } from '../../data-access/sandbox-execution-error.mapper';
import {
  SandboxExecutionError,
  SandboxExecutionFailure,
  SandboxExecutionsPort,
} from '../../data-access/sandbox-executions.port';
import { isPastMotorWindow } from '../../domain/execution-view';
import { ExecutionFiltersComponent } from '../../ui/execution-filters/execution-filters.component';
import {
  ExecutionSummaryComponent,
  SummaryState,
} from '../../ui/execution-summary/execution-summary.component';
import {
  ExecutionTableComponent,
  RegradeRequest,
} from '../../ui/execution-table/execution-table.component';

/** What the summary resource resolves to: figures, or a challenge that has none to give. */
type SummaryResult =
  | { readonly kind: 'ready'; readonly statistics: ChallengeStatistics }
  | { readonly kind: 'unavailable' };

/** The one thing the results area shows at a time. */
type ListState = 'choose' | 'loading' | 'error' | 'empty' | 'filteredEmpty' | 'ready';

/** Practical challenges are the only ones the Sandbox grades. */
const CHALLENGE_QUERY = { type: 'PRACTICAL', size: 100 } as const;

/**
 * Teacher view of the Sandbox executions (tpi-sandbox#576): pick a challenge, see how its
 * submissions were graded, filter and page through them, read the statistics on top and grade again
 * the ones that failed because of the system. It coordinates; the table, the filters and the
 * summary only draw.
 */
// ui-review: executions are a dense table to compare, not a collection to browse (no cards view).
// ui-review: the shell owns the page width, so the page adds no max-width (ui-standardization §1).
@Component({
  selector: 'app-sandbox-executions-page',
  imports: [
    AnnouncePaginationDirective,
    ErrorStateComponent,
    ExecutionFiltersComponent,
    ExecutionSummaryComponent,
    ExecutionTableComponent,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericEmptyState,
    GenericPagination,
    GenericSkeleton,
    GenericSubtitle,
    GenericTitle,
    RouterLink,
    TPipe,
  ],
  templateUrl: './sandbox-executions-page.component.html',
  styleUrl: './sandbox-executions-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SandboxExecutionsPageComponent {
  private readonly port = inject(SandboxExecutionsPort);
  private readonly challengesService = inject(ChallengesService);
  private readonly scopes = inject(ChallengeTestsScopeService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly keys = new IdempotencyKeyStore();

  protected readonly isSimulated = this.port.isSimulated;
  protected readonly pageSize = PAGE_SIZE.list;
  protected readonly skeletonRows = Array.from({ length: PAGE_SIZE.list }, (_, index) => index);

  // ── Filters ──────────────────────────────────────────────────────────────
  protected readonly challengeId = signal('');
  protected readonly status = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  /** Zero-based, like `GenericPagination`. */
  protected readonly page = signal(0);

  protected readonly filtersActive = computed(
    () => this.status() !== '' || this.from() !== '' || this.to() !== '',
  );

  /** A range that ends before it starts matches nothing: it is shown as an error, not requested. */
  private readonly rangeIsInvalid = computed(
    () => this.from() !== '' && this.to() !== '' && this.from() > this.to(),
  );

  // ── Challenges ───────────────────────────────────────────────────────────
  protected readonly challenges = rxResource({
    stream: () => this.challengesService.getOwnChallenges(CHALLENGE_QUERY),
  });

  /** Reading a resource that failed throws, so the value is only read once there is one. */
  protected readonly challengeOptions = computed<SearchableSelectOption[]>(() =>
    this.challenges.hasValue()
      ? this.challenges.value().content.map(challenge => ({
          value: challenge.id,
          label: challenge.title,
        }))
      : [],
  );

  protected readonly challengeTitle = computed(
    () => this.challengeOptions().find(option => option.value === this.challengeId())?.label ?? '',
  );

  // ── Executions ───────────────────────────────────────────────────────────
  private readonly query = computed<SandboxExecutionQuery | undefined>(() => {
    const challengeId = this.challengeId();
    if (challengeId === '' || this.rangeIsInvalid()) return undefined;
    return {
      challengeId,
      ...(this.status() !== '' && { status: this.status() as SandboxExecutionStatus }),
      ...(this.from() !== '' && { from: this.from() }),
      ...(this.to() !== '' && { to: this.to() }),
      page: this.page(),
      pageSize: this.pageSize,
    };
  });

  protected readonly executions = rxResource<
    SandboxExecutionPage,
    SandboxExecutionQuery | undefined
  >({
    params: () => this.query(),
    stream: ({ params }) => this.failingAsSandboxError(this.port.list(params)),
  });

  protected readonly listFailure = computed<SandboxExecutionFailure | null>(() => {
    const error = this.executions.error();
    return error ? toSandboxExecutionError(error).kind : null;
  });

  protected readonly listState = computed<ListState>(() => {
    if (this.challengeId() === '') return 'choose';
    if (this.executions.error()) return 'error';
    if (this.executions.isLoading() || !this.executions.hasValue()) return 'loading';
    if (this.executions.value().items.length > 0) return 'ready';
    return this.filtersActive() ? 'filteredEmpty' : 'empty';
  });

  protected readonly items = computed(() =>
    this.executions.hasValue() ? this.executions.value().items : [],
  );

  protected readonly total = computed(() =>
    this.executions.hasValue() ? this.executions.value().totalElements : 0,
  );

  // ── Statistics ───────────────────────────────────────────────────────────
  protected readonly summary = rxResource<SummaryResult, string | undefined>({
    params: () => (this.challengeId() === '' ? undefined : this.challengeId()),
    stream: ({ params }) =>
      this.failingAsSandboxError(
        this.scopes
          .scopeOf(params)
          .pipe(
            switchMap(scope =>
              scope === null
                ? of<SummaryResult>({ kind: 'unavailable' })
                : this.port
                    .statistics(scope)
                    .pipe(map((statistics): SummaryResult => ({ kind: 'ready', statistics }))),
            ),
          ),
      ),
  });

  protected readonly summaryState = computed<SummaryState>(() => {
    const error = this.summary.error();
    if (error) return toSandboxExecutionError(error).kind === 'forbidden' ? 'forbidden' : 'error';
    if (this.summary.isLoading() || !this.summary.hasValue()) return 'loading';
    return this.summary.value().kind;
  });

  protected readonly statistics = computed(() => {
    const result = this.summary.hasValue() ? this.summary.value() : null;
    return result?.kind === 'ready' ? result.statistics : null;
  });

  // ── Grade again ──────────────────────────────────────────────────────────
  protected readonly confirmOpen = signal(false);
  protected readonly pending = signal<SandboxExecution | null>(null);
  /** The Motor has probably closed the correction that is about to be graded again. */
  protected readonly pendingPastMotorWindow = computed(() => {
    const execution = this.pending();
    return execution !== null && isPastMotorWindow(execution.queuedAt);
  });
  /** Execution being graded again; while it is set, no other confirmation opens. */
  protected readonly regradingId = signal<string | null>(null);

  private trigger: GenericButton | null = null;
  private readonly resultsHeading = viewChild<unknown, ElementRef<HTMLElement>>('resultsHeading', {
    read: ElementRef,
  });
  /** After a regrade the row may be gone, so the focus waits at the heading of the results. */
  private focusResultsWhenLoaded = false;

  constructor() {
    effect(() => {
      // Read first: an `&&` with the flag would skip the read and the effect would never rerun.
      const status = this.executions.status();
      if (!this.focusResultsWhenLoaded) return;
      if (status === 'error') this.focusResultsWhenLoaded = false;
      if (status !== 'resolved') return;
      this.focusResultsWhenLoaded = false;
      afterNextRender(() => this.resultsHeading()?.nativeElement.focus(), {
        injector: this.injector,
      });
    });
  }

  // ── Handlers ─────────────────────────────────────────────────────────────
  protected onChallenge(challengeId: string): void {
    this.challengeId.set(challengeId);
    this.page.set(0);
  }

  protected onStatus(status: string): void {
    this.status.set(status);
    this.page.set(0);
  }

  protected onFrom(from: string): void {
    this.from.set(from);
    this.page.set(0);
  }

  protected onTo(to: string): void {
    this.to.set(to);
    this.page.set(0);
  }

  protected clearFilters(): void {
    this.status.set('');
    this.from.set('');
    this.to.set('');
    this.page.set(0);
  }

  /** Only the page changed: the list starts again at the top, so the focus goes to its heading. */
  protected onPage(page: number): void {
    this.page.set(page);
    this.focusResultsWhenLoaded = true;
  }

  protected onRegradeRequested(request: RegradeRequest): void {
    if (this.regradingId() !== null) return;
    this.trigger = request.trigger;
    this.pending.set(request.execution);
    this.confirmOpen.set(true);
  }

  protected onRegradeCancelled(): void {
    this.pending.set(null);
    this.trigger?.focus();
  }

  protected onRegradeConfirmed(): void {
    const execution = this.pending();
    if (execution === null || this.regradingId() !== null) return;

    this.regradingId.set(execution.id);
    this.port
      .regrade(execution.id, this.keys.keyFor(execution.id))
      .pipe(finalize(() => this.regradingId.set(null)))
      .subscribe({
        next: () => this.onRegraded(execution),
        error: (error: unknown) => this.onRegradeFailed(execution, toSandboxExecutionError(error)),
      });
  }

  private onRegraded(execution: SandboxExecution): void {
    this.keys.release(execution.id);
    this.pending.set(null);
    this.toast.success(
      this.i18n.t('sandboxExecutions.regrade.success', { attempt: execution.attemptId }),
    );
    this.focusResultsWhenLoaded = true;
    this.executions.reload();
  }

  /**
   * A refusal or a stale row ends the action, so its key is released; a lost answer or a full queue
   * may have been served, so the same action keeps its key and a new try is a replay, not a new run.
   */
  private onRegradeFailed(execution: SandboxExecution, failure: SandboxExecutionError): void {
    const staleRow = failure.kind === 'notFound' || failure.kind === 'notRegradable';
    if (
      staleRow ||
      failure.kind === 'forbidden' ||
      failure.kind === 'idempotencyConflict' ||
      failure.kind === 'missingKey'
    ) {
      this.keys.release(execution.id);
    }
    this.pending.set(null);
    this.toast.error(this.regradeErrorText(failure));
    if (staleRow) this.executions.reload();
    afterNextRender(() => this.trigger?.focus(), { injector: this.injector });
  }

  private regradeErrorText(failure: SandboxExecutionError): string {
    const text = (key: string, params?: Record<string, string | number>): string =>
      this.i18n.t(`sandboxExecutions.regrade.errors.${key}`, params);
    switch (failure.kind) {
      case 'forbidden':
      case 'notFound':
      case 'notRegradable':
      case 'network':
        return text(failure.kind);
      case 'idempotencyConflict':
      case 'missingKey':
        return text('request');
      case 'queueFull':
        return failure.retryAfterSeconds === null
          ? text('queueFullNoTime')
          : text('queueFull', { seconds: failure.retryAfterSeconds });
      default:
        return text('unknown');
    }
  }

  protected loadErrorDescription(): string {
    const kind = this.listFailure();
    const known = kind === 'forbidden' || kind === 'notFound' || kind === 'network';
    return this.i18n.t(`sandboxExecutions.loadError.${known ? kind : 'unknown'}`);
  }

  /** A refusal or a missing challenge cannot be fixed by asking again. */
  protected canRetryList(): boolean {
    const kind = this.listFailure();
    return kind !== 'forbidden' && kind !== 'notFound';
  }

  private failingAsSandboxError<T>(source: Observable<T>): Observable<T> {
    return source.pipe(
      catchError((error: unknown) => throwError(() => toSandboxExecutionError(error))),
    );
  }
}
