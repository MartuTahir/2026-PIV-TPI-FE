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
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { finalize } from 'rxjs';

import {
  GenericBadge,
  GenericBreadcrumb,
  GenericBreadcrumbItem,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericBackLink,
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

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { challengeErrorStatus } from '../../data-access/challenge-error-message';
import {
  TrackingContext,
  TrackingRow,
  canAnnulAttempt,
  trackingRows,
  trackingState,
  trackingSummary,
} from '../../data-access/submission-tracking.models';
import { SubmissionTrackingService } from '../../data-access/submission-tracking.service';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { EvidenceEntryLinkComponent } from '../../practical-challenges/evidence/ui/evidence-entry-link/evidence-entry-link.component';
import { UserMiniProfileComponent } from '../../../../shared/ui/user-mini-profile/user-mini-profile.component';

/** Teacher tracking is scoped by the challenge route and the explicit cohort query parameter. */
// ui-review: student submission tracking is a dense data table; a cards view adds nothing.
// ui-review: UI-072 error state is rendered with a dedicated callout and retry button.
@Component({
  selector: 'app-submission-tracking-page',
  imports: [
    OverlayFocusDirective,
    TPipe,
    GenericBadge,
    GenericBreadcrumb,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericBackLink,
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
  private readonly toast = inject(ToastService);
  private readonly permissions = inject(PermissionsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly i18n = inject(I18nPort);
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
  readonly backUrl = computed(() =>
    this.router.serializeUrl(
      this.router.createUrlTree(['/challenges'], {
        queryParams: {
          challenge: this.params().get('challengeId'),
          cohortId: this.query().get('cohortId'),
        },
      }),
    ),
  );
  readonly resource = this.service.resource(this.context);
  readonly snapshot = computed(() =>
    this.resource.hasValue() && !this.resource.isLoading() ? this.resource.value() : undefined,
  );
  readonly rows = computed(() => (this.snapshot() ? trackingRows(this.snapshot()!) : []));
  readonly summary = computed(() => trackingSummary(this.rows()));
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
  readonly errorKey = computed(() => {
    const resourceError: unknown = this.resource.error();
    const error =
      resourceError instanceof Error && resourceError.cause ? resourceError.cause : resourceError;
    // Motor's 403 arrives as `ApiError` through the interceptor, a raw one as `HttpErrorResponse`.
    return challengeErrorStatus(error) === 403
      ? 'submissionTracking.forbidden'
      : 'submissionTracking.loadError';
  });
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const keys = ['student', 'state', 'started', 'score'];
    // Capability-only reviewers need the action column for the evidence hand-off.
    return (this.canWrite() || this.showsEvidence() ? [...keys, 'action'] : keys).map(key => ({
      key,
      header: this.i18n.t('submissionTracking.columns.' + key),
    }));
  });
  readonly tableRows = computed<GenericTableRow[]>(() => this.rows().map(row => ({ id: row.id })));
  readonly rowMap = computed(() => new Map(this.rows().map(row => [row.id, row])));
  readonly breadcrumbs = computed<GenericBreadcrumbItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'catalog', label: this.i18n.t('submissionTracking.catalog') },
      {
        id: 'challenge',
        label: this.snapshot()?.challenge.title ?? this.i18n.t('submissionTracking.challenge'),
      },
      { id: 'tracking', label: this.i18n.t('submissionTracking.breadcrumb') },
    ];
  });

  constructor() {
    effect(() => {
      this.context();
      this.selected.set(null);
      this.mutationError.set('');
    });
    afterNextRender(() => this.heading()?.nativeElement.focus());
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
    return Number.isNaN(parsed.getTime())
      ? '—'
      : new Intl.DateTimeFormat(this.i18n.lang() === 'es' ? 'es-AR' : 'en', {
          dateStyle: 'short',
          timeStyle: 'short',
        }).format(parsed);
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
    return new Intl.NumberFormat(this.i18n.lang()).format(score);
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
            this.i18n.t(
              challengeErrorStatus(error) === 409
                ? 'submissionTracking.closedError'
                : 'submissionTracking.annulError',
            ),
          );
        },
      });
  }

  navigateBreadcrumb(item: GenericBreadcrumbItem): void {
    const challengeId = this.params().get('challengeId');
    if (item.id === 'catalog') void this.router.navigate(['/challenges']);
    else if (item.id === 'challenge' && challengeId) {
      void this.router.navigate(['/challenges', challengeId]);
    }
  }

  /** The kit back link is a plain anchor: route in-app unless the user asked for a new tab. */
  navigateBack(event: MouseEvent): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    void this.router.navigateByUrl(this.backUrl());
  }

  private sameContext(context: TrackingContext): boolean {
    return (
      this.context()?.challengeId === context.challengeId &&
      this.context()?.cohortId === context.cohortId
    );
  }
}
