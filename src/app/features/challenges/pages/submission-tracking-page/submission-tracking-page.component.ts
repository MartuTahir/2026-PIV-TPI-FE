import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { Subscription, finalize } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericModal,
  GenericSkeleton,
  GenericStat,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTextarea,
  GenericTitle,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../core/pagination';
import { pollEvery } from '../../../../core/utils/poll-every';
import {
  BreadcrumbService,
  PageCrumb,
  ParentCrumb,
} from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';

import { ToastService } from '../../../../core/services/toast.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { errorCodeMessage, userErrorMessage } from '../../../../core/http/user-error-message';
import { challengeErrorStatus } from '../../data-access/challenge-error-message';
import {
  TrackingContext,
  TrackingRow,
  TrackingSnapshot,
  canAnnulAttempt,
  isVariantAttempt,
  trackingRows,
  trackingState,
  trackingSummary,
} from '../../data-access/submission-tracking.models';
import { SubmissionTrackingService } from '../../data-access/submission-tracking.service';
import {
  CourseIntegrityRow,
  similarityPercent,
} from '../../practical-challenges/evidence/data-access/evidence-integrity';
import { IntegrityBoardService } from '../../practical-challenges/evidence/data-access/integrity-board.service';
import { variantLabel } from '../../practical-challenges/data-access/challenge-variants.rules';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { EvidenceEntryLinkComponent } from '../../practical-challenges/evidence/ui/evidence-entry-link/evidence-entry-link.component';
import { UserMiniProfileComponent } from '../../../../shared/ui/user-mini-profile/user-mini-profile.component';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';

/** How often an open tracking reads the cohort again, to show deliveries that just arrived. */
const TRACKING_REFRESH_MS = 10_000;

/** Teacher tracking is scoped by the challenge route and the explicit cohort query parameter. */
// ui-review: student submission tracking is a dense data table; a cards view adds nothing.
// ui-review: UI-072 error state is rendered with a dedicated callout and retry button.
@Component({
  selector: 'app-submission-tracking-page',
  imports: [
    BackLinkComponent,
    OverlayFocusDirective,
    TPipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericModal,
    GenericSkeleton,
    GenericStat,
    GenericTable,
    GenericTableCell,
    GenericTextarea,
    GenericTitle,
    GenericTooltip,
    EvidenceEntryLinkComponent,
    UserMiniProfileComponent,
  ],
  templateUrl: './submission-tracking-page.component.html',
  styleUrl: './submission-tracking-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubmissionTrackingPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(SubmissionTrackingService);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly integrityBoard = inject(IntegrityBoardService);
  private readonly toast = inject(ToastService);
  private readonly permissions = inject(PermissionsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly i18n = inject(I18nPort);
  private readonly breadcrumbs = inject(BreadcrumbService);

  readonly parentCrumb = computed<ParentCrumb>(() => {
    const cohortId = this.context()?.cohortId;
    if (cohortId) {
      const cohort = this.snapshot()?.cohort;
      const courseLabel = cohort ? cohortDisplayName(cohort) : null;
      const crumbs: PageCrumb[] = [
        { label: this.i18n.t('navbar.items.courses'), path: '/courses' },
      ];
      if (courseLabel) {
        crumbs.push({
          label: courseLabel,
          path: `/courses/${encodeURIComponent(cohortId)}/general`,
        });
      }
      crumbs.push({
        label: this.i18n.t('courses.routes.gradesSubmissions.title'),
        path: `/courses/${encodeURIComponent(cohortId)}/submissions`,
      });
      return crumbs;
    }
    return null;
  });

  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  private readonly query = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private readonly heading = viewChild<unknown, ElementRef<HTMLElement>>('heading', {
    read: ElementRef,
  });
  readonly context = computed<TrackingContext | undefined>(() => {
    const challengeId = this.params().get('challengeId')?.trim();
    const cohortId = this.query().get('cohortId')?.trim();
    return challengeId && cohortId ? { challengeId, cohortId } : undefined;
  });
  /** Back to the Entregas tab of the cohort it was opened from, or to the courses without one. */
  readonly backTree = computed(() => {
    const cohortId = this.context()?.cohortId;
    return cohortId
      ? this.router.createUrlTree(['/courses', cohortId, 'submissions'])
      : this.router.createUrlTree(['/courses']);
  });
  readonly resource = this.service.resource(this.context);
  /**
   * The tracking with its attempts read again by {@link refreshQuietly}; every read in front of the
   * user drops it. A failed background read leaves it as it was, so the table stays on screen.
   */
  private readonly refreshed = signal<TrackingSnapshot | undefined>(undefined);
  /** Whether a background read of the attempts is running. */
  protected readonly refreshing = signal(false);

  /**
   * Whether a row belongs to the tracking and its counts. Every student does here; a challenge
   * that only some students may start leaves the others out.
   * @param _row the row of one student
   * @returns true to show and count it
   */
  protected isTracked(_row: TrackingRow): boolean {
    return true;
  }
  private refreshRead?: Subscription;
  readonly snapshot = computed(() =>
    this.resource.hasValue() && !this.resource.isLoading()
      ? (this.refreshed() ?? this.resource.value())
      : undefined,
  );
  /** The tracking is being read in front of the user: the first read, a retry or a new course. */
  readonly loadingInFront = computed(() => this.resource.isLoading());
  readonly rows = computed(() =>
    this.snapshot() ? trackingRows(this.snapshot()!).filter(row => this.isTracked(row)) : [],
  );
  readonly summary = computed(() => trackingSummary(this.rows()));
  readonly pageSize = persistedPageSize(PAGE_SIZE.dense);
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.dense;
  readonly selected = signal<TrackingRow | null>(null);
  readonly reason = signal('');
  readonly submitted = signal(false);
  readonly submitting = signal(false);
  readonly mutationError = signal('');
  readonly reasonError = computed(() =>
    this.submitted() && !this.reason().trim()
      ? this.i18n.t('submissionTracking.reasonRequired')
      : '',
  );
  readonly canWrite = computed(() => {
    const role = this.snapshot()?.cohort.professorRole;
    return role === 'PROFESSOR' || role === 'GESTOR';
  });
  readonly canReviewEvidence = computed(() => this.permissions.can('viewAttemptEvidence'));
  /** The evidence route belongs to the practical slice, so a theoretical challenge has none. */
  readonly showsEvidence = computed(
    () => this.canReviewEvidence() && this.snapshot()?.challenge.type === 'PRACTICAL',
  );
  /**
   * Load failure text: the text of a specific backend `code` first, then this screen's 403 text
   * (the generic `access-denied` type must not replace it), then the agreed type text or the
   * screen text. Never the backend detail.
   */
  readonly errorMessage = computed(() => {
    this.i18n.lang();
    const resourceError: unknown = this.resource.error();
    const error =
      resourceError instanceof Error && resourceError.cause ? resourceError.cause : resourceError;
    // Motor's 403 arrives as `ApiError` through the interceptor, a raw one as `HttpErrorResponse`.
    return (
      errorCodeMessage(error, this.i18n) ??
      (challengeErrorStatus(error) === 403
        ? this.i18n.t('submissionTracking.forbidden')
        : userErrorMessage(error, this.i18n, this.i18n.t('submissionTracking.loadError')))
    );
  });
  /** Hook of the theoretical tracking, which extends this page: whether a row opens its delivery. */
  readonly showsTeacherReview = computed(() => false);
  /** The variant column appears only when some attempt of the table ran on a variant. */
  readonly showsVariants = computed(() =>
    (this.snapshot()?.attempts ?? []).some(attempt => isVariantAttempt(attempt)),
  );
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const keys = this.showsVariants()
      ? ['student', 'variant', 'state', 'started', 'score']
      : ['student', 'state', 'started', 'score'];
    // The signals sit next to the attempts for who may read the evidence of a practical challenge.
    const withSignals = this.showsEvidence() ? [...keys, 'signals', 'similarity'] : keys;
    // Capability-only reviewers need the action column for the evidence hand-off.
    const hasActions = this.canWrite() || this.showsEvidence() || this.showsTeacherReview();
    return (hasActions ? [...withSignals, 'action'] : withSignals).map(key => ({
      key,
      header: this.i18n.t(
        key === 'variant' ? 'challengeVariants.columns.label' : 'submissionTracking.columns.' + key,
      ),
    }));
  });
  /** The signals of each attempt of the challenge, by attempt id; empty until they are read. */
  private readonly board = signal<ReadonlyMap<string, CourseIntegrityRow>>(new Map());
  /** Whether the signals are being read, were read, or could not be read. */
  readonly boardState = signal<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  private boardRead?: Subscription;
  readonly tableRows = computed<GenericTableRow[]>(() => this.rows().map(row => ({ id: row.id })));
  readonly rowMap = computed(() => new Map(this.rows().map(row => [row.id, row])));

  constructor() {
    this.breadcrumbs.bindParentCrumb(() => this.parentCrumb());
    effect(() => {
      this.context();
      this.selected.set(null);
      this.mutationError.set('');
    });
    effect(() => {
      const tracked = this.context();
      const wanted = this.showsEvidence();
      untracked(() => this.readBoard(wanted ? tracked : undefined));
    });
    effect(() => {
      if (this.resource.isLoading()) untracked(() => this.dropRefresh());
    });
    this.destroyRef.onDestroy(() => {
      this.boardRead?.unsubscribe();
      this.refreshRead?.unsubscribe();
    });
    // Students deliver while the professor has this page open. Nothing on screen announces a new
    // delivery, so the attempts are read again in the background; a correction that lands is noticed
    // the same way. The table stays on screen during the read.
    pollEvery(() => this.refreshQuietly(), {
      intervalMs: TRACKING_REFRESH_MS,
      isBusy: () => this.resource.isLoading() || this.refreshing(),
    });
    afterNextRender(() => this.heading()?.nativeElement.focus());
  }

  /**
   * Reads the attempts again in the background, keeping the table on screen meanwhile: for a
   * screen that refreshes itself, where a skeleton on every read would make it blink. Only the
   * attempts change with a delivery or a correction, so the challenge, cohort and students are kept.
   */
  protected refreshQuietly(): void {
    const current = this.snapshot();
    if (!current || this.refreshing()) return;
    this.refreshing.set(true);
    // error-toast-exempt: a background read nobody asked for; the table keeps the last good read.
    this.refreshRead = this.service
      .refreshAttempts(current)
      .pipe(finalize(() => this.refreshing.set(false)))
      .subscribe({
        next: snapshot => {
          if (this.sameContext(snapshot.context)) this.refreshed.set(snapshot);
        },
        error: () => undefined,
      });
  }

  /** Cancels a background read and forgets its answer, for a read in front of the user. */
  private dropRefresh(): void {
    this.refreshRead?.unsubscribe();
    this.refreshing.set(false);
    this.refreshed.set(undefined);
  }

  /** Reads the signals of the challenge in the background, so a slow read never holds the table. */
  private readBoard(tracked: TrackingContext | undefined): void {
    this.boardRead?.unsubscribe();
    this.board.set(new Map());
    if (!tracked) {
      this.boardState.set('idle');
      return;
    }
    this.boardState.set('loading');
    this.boardRead = this.integrityBoard.board(tracked.cohortId, tracked.challengeId).subscribe({
      next: board => {
        this.board.set(board);
        this.boardState.set('ready');
      },
      error: () => this.boardState.set('failed'),
    });
  }

  /** Signals to review of an attempt, a dash while unknown. */
  signalsLabel(row: TrackingRow): string {
    const signals = this.signalsOf(row);
    return signals ? String(signals.priorityCount) : this.pendingLabel(row);
  }

  /** Highest similarity of an attempt with another submission of the course, a dash when it has none. */
  similarityLabel(row: TrackingRow): string {
    const signals = this.signalsOf(row);
    if (!signals) return this.pendingLabel(row);
    return signals.maxSimilarity === null ? '—' : `${similarityPercent(signals.maxSimilarity)} %`;
  }

  private signalsOf(row: TrackingRow): CourseIntegrityRow | undefined {
    return row.attempt ? this.board().get(row.attempt.attemptId) : undefined;
  }

  private pendingLabel(row: TrackingRow): string {
    return row.attempt && this.boardState() === 'loading' ? '…' : '—';
  }

  rowFor(row: GenericTableRow): TrackingRow {
    return this.rowMap().get(String(row['id']))!;
  }

  studentLabel(row: TrackingRow): string {
    return row.name ?? this.i18n.t('submissionTracking.unknownName');
  }

  stateLabel(row: TrackingRow): string {
    return this.i18n.t('submissionTracking.states.' + trackingState(row.attempt));
  }

  /**
   * Variant the attempt ran on: its number in the pool when the pool can be read, else its id
   * shortened. An attempt on the base itself is named as the base.
   */
  variantText(row: TrackingRow): string {
    const attempt = row.attempt;
    if (!attempt) return '—';
    if (!isVariantAttempt(attempt)) return this.i18n.t('challengeVariants.base');
    const variantId = attempt.variantId ?? '';
    const pool = this.snapshot()?.variantPool ?? null;
    if (pool?.some(item => item.id === variantId)) {
      const label = variantLabel({ id: variantId, challengeId: attempt.challengeId }, pool);
      if (label.kind === 'variant') {
        return this.i18n.t('challengeVariants.variantNumber', { number: label.number });
      }
    }
    return this.i18n.t('challengeVariants.review.variantFallback', { id: variantId.slice(0, 8) });
  }

  /** Outlined badges mark closures without an academic result, apart from a failed grade. */
  stateAppearance(row: TrackingRow): 'soft' | 'outline' {
    return ['cancelled', 'expired', 'abandoned', 'failed'].includes(trackingState(row.attempt))
      ? 'outline'
      : 'soft';
  }

  stateTone(row: TrackingRow): 'primary' | 'gold' | 'success' | 'danger' | 'neutral' {
    switch (trackingState(row.attempt)) {
      case 'solving':
      case 'provisioning':
        return 'primary';
      case 'awaitingCorrection':
        return 'gold';
      case 'passed':
        return 'success';
      case 'cancelled':
      case 'notPassed':
        return 'danger';
      default:
        return 'neutral';
    }
  }

  startedLabel(row: TrackingRow): string {
    const date = row.attempt?.startedAt;
    if (!date) return '—';
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime()) ? '—' : this.regionalFormat.dateTime(date);
  }

  /** Score that counts (G09-HU41): the effective one when the engine reports it. */
  scoreLabel(row: TrackingRow): string {
    const attempt = row.attempt;
    const score = attempt?.effectiveScore ?? attempt?.score;
    // Motor returns a raw corrector score, not a guaranteed /100 scale.
    return score == null ? '—' : this.formatScore(score);
  }

  /** Original score, shown only when the retry penalty changed it. */
  rawScoreLabel(row: TrackingRow): string {
    const attempt = row.attempt;
    if (attempt?.effectiveScore == null || attempt.score == null) return '';
    if (attempt.effectiveScore === attempt.score) return '';
    return this.i18n.t('submissionTracking.rawScore', { score: this.formatScore(attempt.score) });
  }

  private formatScore(score: number): string {
    return this.regionalFormat.number(score);
  }

  /** Whether the row offers annulment at all; closed attempts show no button. */
  annullable(row: TrackingRow): boolean {
    return this.canWrite() && canAnnulAttempt(row.attempt);
  }

  canAnnul(row: TrackingRow): boolean {
    return this.annullable(row) && !this.submitting();
  }

  annulLabel(row: TrackingRow): string {
    return this.i18n.t('submissionTracking.annulFor', { name: this.studentLabel(row) });
  }

  openAnnulment(row: TrackingRow): void {
    if (!this.canAnnul(row)) return;
    this.reason.set('');
    this.submitted.set(false);
    this.mutationError.set('');
    this.selected.set(row);
  }

  closeAnnulment(): void {
    if (!this.submitting()) this.selected.set(null);
  }

  submitAnnulment(event: Event): void {
    event.preventDefault();
    this.submitted.set(true);
    const row = this.selected();
    const context = this.context();
    if (!context || !row?.attempt || !this.canAnnul(row)) return;
    if (this.reasonError()) {
      afterNextRender(
        () =>
          this.host.nativeElement
            .querySelector<HTMLElement>('.annul-form [aria-invalid="true"]')
            ?.focus(),
        { injector: this.injector },
      );
      return;
    }
    this.submitting.set(true);
    this.mutationError.set('');
    this.service
      .annul(context, row.attempt.attemptId, this.reason())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.submitting.set(false)),
      )
      .subscribe({
        next: () => {
          if (!this.sameContext(context)) return;
          this.selected.set(null);
          this.toast.success(this.i18n.t('submissionTracking.annulled'));
          this.resource.reload();
        },
        error: (error: unknown) => {
          if (!this.sameContext(context)) return;
          this.mutationError.set(
            errorCodeMessage(error, this.i18n) ??
              this.i18n.t(
                challengeErrorStatus(error) === 409
                  ? 'submissionTracking.closedError'
                  : challengeErrorStatus(error) === 403
                    ? 'submissionTracking.forbidden'
                    : 'submissionTracking.annulError',
              ),
          );
        },
      });
  }

  private sameContext(context: TrackingContext): boolean {
    return (
      this.context()?.challengeId === context.challengeId &&
      this.context()?.cohortId === context.cohortId
    );
  }
}
