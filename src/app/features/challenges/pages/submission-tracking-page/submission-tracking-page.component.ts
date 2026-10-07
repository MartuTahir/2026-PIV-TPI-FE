import { A11yModule } from '@angular/cdk/a11y';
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
  GenericSpinner,
  GenericStat,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import {
  TrackingContext,
  TrackingRow,
  canAnnulAttempt,
  trackingRows,
  trackingState,
  trackingSummary,
} from '../../data-access/submission-tracking.models';
import { SubmissionTrackingService } from '../../data-access/submission-tracking.service';

/** Teacher tracking is scoped by the challenge route and the explicit cohort query parameter. */
@Component({
  selector: 'app-submission-tracking-page',
  imports: [
    A11yModule,
    TPipe,
    GenericBadge,
    GenericBreadcrumb,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericBackLink,
    GenericModal,
    GenericSpinner,
    GenericStat,
    GenericTable,
    GenericTableCell,
    GenericTextarea,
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
  private readonly destroyRef = inject(DestroyRef);
  readonly i18n = inject(I18nPort);
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  private readonly query = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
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
  readonly errorKey = computed(() => {
    const resourceError: unknown = this.resource.error();
    const error =
      resourceError instanceof Error && resourceError.cause ? resourceError.cause : resourceError;
    return error instanceof HttpErrorResponse && error.status === 403
      ? 'submissionTracking.forbidden'
      : 'submissionTracking.loadError';
  });
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return ['student', 'state', 'started', 'score', 'action'].map(key => ({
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
      case 'failed':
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

  scoreLabel(row: TrackingRow): string {
    const score = row.attempt?.score;
    // Motor returns a raw corrector score, not a guaranteed /100 scale.
    return score == null ? '—' : new Intl.NumberFormat(this.i18n.lang()).format(score);
  }

  canAnnul(row: TrackingRow): boolean {
    return this.canWrite() && !this.submitting() && canAnnulAttempt(row.attempt);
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
    if (!context || !row?.attempt || !this.canAnnul(row) || this.reasonError()) return;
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
              error instanceof HttpErrorResponse && error.status === 409
                ? 'submissionTracking.closedError'
                : 'submissionTracking.annulError',
            ),
          );
        },
      });
  }

  navigateCatalog(item?: GenericBreadcrumbItem): void {
    void this.router.navigate(['/challenges'], {
      queryParams:
        item?.id === 'catalog'
          ? {}
          : {
              challenge: this.params().get('challengeId'),
              cohortId: this.query().get('cohortId'),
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
