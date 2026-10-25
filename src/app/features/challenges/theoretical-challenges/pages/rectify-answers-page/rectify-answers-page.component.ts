import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericEmptyState,
  GenericInput,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericSubtitle,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { BackLinkComponent } from '../../../../../shared/ui/back-link/back-link.component';
import { ChallengesService } from '../../../data-access/challenges.service';
import { challengeErrorStatus } from '../../../data-access/challenge-error-message';
import { injectTheoreticalContentResources } from '../../data-access/theoretical-content';
import { gradeError, reasonError, typedCents } from '../../data-access/correction-grading';
import { formatInScale, toStoredCents } from '../../data-access/grade-scale';
import {
  bulkGradeError,
  bulkReasonError,
  calculateBulkImpact,
  hasDivergentMaxPoints,
  summarizeBulkErrors,
} from '../../data-access/settled-corrections-bulk';
import {
  BulkImpactSummary,
  BulkRectifyMode,
  BulkRectifyResponse,
  SettledCorrectionAnswer,
} from '../../data-access/settled-corrections.models';
import {
  filterSettledCorrections,
  readSettledCorrectionFilters,
  settledQuestionChoices,
  SettledCorrectionFilters,
} from '../../data-access/settled-corrections-filters';
import {
  BulkRectifyPartialFailure,
  SettledCorrectionsService,
} from '../../data-access/settled-corrections.service';
import { CorrectionCardComponent } from '../../ui/correction-card/correction-card.component';
import { AppealQueuePageComponent } from '../appeal-queue-page/appeal-queue-page.component';

@Component({
  selector: 'app-rectify-answers-page',
  imports: [
    AppealQueuePageComponent,
    BackLinkComponent,
    CorrectionCardComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericEmptyState,
    GenericInput,
    GenericRadioGroup,
    GenericSelect,
    GenericSpinner,
    GenericSubtitle,
    GenericTextarea,
    GenericTitle,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './rectify-answers-page.component.html',
  styleUrl: './rectify-answers-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RectifyAnswersPageComponent {
  private readonly service = inject(SettledCorrectionsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly challenges = inject(ChallengesService);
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
  readonly challengeId = computed(() => this.params().get('challengeId')?.trim() ?? undefined);
  private readonly contentResources = injectTheoreticalContentResources(
    this.challenges,
    this.challengeId,
  );
  readonly challenge = this.contentResources.challenge;
  readonly versions = this.contentResources.versions;
  readonly contentId = this.contentResources.contentId;
  readonly backTree = computed(() =>
    this.router.createUrlTree(['/challenges', this.challengeId(), 'tracking'], {
      queryParams: { cohortId: this.query().get('cohortId') },
    }),
  );
  readonly resource = this.service.resource(this.contentId);
  readonly items = computed(() => this.resource.value() ?? []);
  readonly filters = computed(() =>
    readSettledCorrectionFilters(
      {
        question: this.query().get('question'),
        result: this.query().get('result'),
        graded_by: this.query().get('graded_by'),
      },
      this.items(),
    ),
  );
  readonly filteredItems = computed(() => filterSettledCorrections(this.items(), this.filters()));
  /** `appealed` swaps the settled answers for the appeals still waiting in this content (HU122). */
  readonly status = computed<'' | 'appealed'>(() =>
    this.query().get('status') === 'appealed' ? 'appealed' : '',
  );
  readonly statusOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t('rectifyAnswers.filters.statusOptions.none') },
    { value: 'appealed', label: this.i18n.t('rectifyAnswers.filters.statusOptions.appealed') },
  ]);
  readonly questionOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t('rectifyAnswers.filters.allQuestions') },
    ...settledQuestionChoices(this.items()).map(question => ({
      value: String(question.id),
      label: this.i18n.t('rectifyAnswers.filters.questionOption', {
        number: question.number,
        statement:
          question.statement.length > 72
            ? question.statement.slice(0, 72) + '…'
            : question.statement,
        count: question.count,
      }),
    })),
  ]);
  readonly resultOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t('rectifyAnswers.filters.all') },
    ...(['correct', 'partial', 'failed'] as const).map(result => ({
      value: result,
      label: this.i18n.t('rectifyAnswers.filters.results.' + result),
    })),
  ]);
  readonly sourceOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t('rectifyAnswers.filters.all') },
    ...(['TEACHER', 'AI', 'AUTO'] as const).map(source => ({
      value: source,
      label: this.i18n.t('rectifyAnswers.sources.' + source),
    })),
  ]);
  readonly selected = signal<SettledCorrectionAnswer | null>(null);
  readonly history = this.service.history(() => this.selected()?.correctionId);
  readonly typed = signal<Record<string, string>>({});
  readonly reasons = signal<Record<string, string>>({});
  readonly errors = signal<Record<string, string>>({});
  readonly reasonErrors = signal<Record<string, string>>({});
  readonly submitting = signal<string | null>(null);
  readonly notice = signal(false);
  readonly expired = signal(false);
  readonly failed = signal(false);
  private readonly heading = viewChild<unknown, ElementRef<HTMLElement>>('heading', {
    read: ElementRef,
  });
  private readonly expiredNotice = viewChild<ElementRef<HTMLElement>>('expiredNotice');

  // Estado para la acción masiva (HU / Paso 2)
  readonly selectedQuestionId = computed<number | null>(() => {
    const q = this.filters().question;
    if (!q) return null;
    const num = Number(q);
    return Number.isSafeInteger(num) && num > 0 ? num : null;
  });
  readonly currentQuestionChoice = computed(() => {
    const qId = this.selectedQuestionId();
    if (qId === null) return null;
    return settledQuestionChoices(this.items()).find(q => q.id === qId) ?? null;
  });
  readonly hasDivergentMax = computed(() => hasDivergentMaxPoints(this.filteredItems()));
  readonly bulkDisabled = computed(
    () => !this.selectedQuestionId() || this.filteredItems().length === 0,
  );
  readonly truncatedQuestionStatement = computed(() => {
    const stmt = this.currentQuestionChoice()?.statement ?? '';
    return stmt.length > 72 ? stmt.slice(0, 72) + '…' : stmt;
  });

  readonly bulkDrawerOpen = signal(false);
  readonly bulkModalOpen = this.bulkDrawerOpen;
  readonly bulkMode = signal<BulkRectifyMode>('FULL_SCORE');
  readonly bulkGrade = signal('');
  readonly bulkReason = signal('');
  readonly bulkSubmitting = signal(false);
  readonly bulkProgressCurrent = signal(0);
  readonly bulkProgressTotal = signal(0);
  readonly bulkDone = signal(false);
  readonly bulkResult = signal<BulkRectifyResponse | null>(null);
  readonly bulkBatchError = signal<string | null>(null);
  readonly bulkRemainingIds = signal<readonly string[] | null>(null);
  readonly bulkGradeErrorMsg = signal('');
  readonly bulkReasonErrorMsg = signal('');

  readonly bulkModeOptions = computed<GenericRadioOption[]>(() => [
    { value: 'FULL_SCORE', label: this.i18n.t('rectifyAnswers.bulk.modes.FULL_SCORE') },
    { value: 'ZERO', label: this.i18n.t('rectifyAnswers.bulk.modes.ZERO') },
    {
      value: 'POINTS',
      label: this.i18n.t('rectifyAnswers.bulk.modes.POINTS'),
      disabled: this.hasDivergentMax(),
    },
  ]);

  readonly maxPossibleGrade = computed(() => {
    const items = this.filteredItems();
    if (items.length === 0) return '0';
    const maxPoints = items[0]?.points ?? 0;
    const gradeScale = items[0]?.gradeScale ?? 100;
    return formatInScale(maxPoints, gradeScale, this.i18n.locale());
  });

  readonly bulkImpact = computed<BulkImpactSummary>(() => {
    return calculateBulkImpact(
      this.filteredItems(),
      this.bulkMode(),
      this.bulkGrade(),
      this.i18n.locale(),
    );
  });

  readonly filterSummaryText = computed(() => {
    // Solo lo que el profesor realmente filtró: la pregunta ya figura en el encabezado del panel.
    const f = this.filters();
    return {
      result: f.result ? this.i18n.t(`rectifyAnswers.filters.results.${f.result}`) : null,
      gradedBy: f.gradedBy ? this.i18n.t(`rectifyAnswers.sources.${f.gradedBy}`) : null,
    };
  });

  readonly bulkErrorsSummary = computed(() => {
    const res = this.bulkResult();
    if (!res || res.failed === 0) return [];
    return summarizeBulkErrors(res.results, this.i18n);
  });

  constructor() {
    effect(() => {
      this.challengeId();
      this.selected.set(null);
      this.typed.set({});
      this.reasons.set({});
      this.errors.set({});
      this.reasonErrors.set({});
      this.notice.set(false);
      this.expired.set(false);
      this.failed.set(false);
      this.bulkModalOpen.set(false);
      this.bulkDone.set(false);
      this.bulkResult.set(null);
      this.bulkBatchError.set(null);
      this.bulkRemainingIds.set(null);
    });
    afterNextRender(() => this.heading()?.nativeElement.focus());
  }

  reloadContent(): void {
    this.challenge.reload();
    this.versions.reload();
  }

  setFilter(key: keyof SettledCorrectionFilters, value: string): void {
    this.navigateFilters({ ...this.filters(), [key]: value });
  }

  setStatus(value: string): void {
    // The settled-answer filters mean nothing for appeals, so they go with the switch.
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        status: value === 'appealed' ? value : null,
        question: null,
        result: null,
        graded_by: null,
      },
      queryParamsHandling: 'merge',
    });
  }

  clearFilters(): void {
    this.navigateFilters({ question: '', result: '', gradedBy: '' });
  }

  private navigateFilters(filters: Readonly<Record<keyof SettledCorrectionFilters, string>>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        question: filters.question || null,
        result: filters.result || null,
        graded_by: filters.gradedBy || null,
      },
      queryParamsHandling: 'merge',
    });
  }

  score(score: number, item: SettledCorrectionAnswer): string {
    return formatInScale(score, item.gradeScale, this.i18n.locale());
  }

  suggestionOf(item: SettledCorrectionAnswer): string | null {
    const points = item.suggestion?.suggestedPoints;
    return points == null ? null : this.score(points, item);
  }

  type(id: string, value: string): void {
    this.typed.update(all => ({ ...all, [id]: value }));
    this.errors.update(all => ({ ...all, [id]: '' }));
  }

  typeReason(id: string, value: string): void {
    this.reasons.update(all => ({ ...all, [id]: value }));
    this.reasonErrors.update(all => ({ ...all, [id]: '' }));
  }

  settle(item: SettledCorrectionAnswer): void {
    if (this.submitting() !== null) return;
    const challengeId = this.challengeId();
    const typed = this.typed()[item.correctionId] ?? this.score(item.currentScore, item);
    const reason = this.reasons()[item.correctionId] ?? '';
    const invalidGrade = gradeError(this.i18n, typed, item);
    const invalidReason = reasonError(this.i18n, reason, true);
    this.errors.update(all => ({ ...all, [item.correctionId]: invalidGrade ?? '' }));
    this.reasonErrors.update(all => ({ ...all, [item.correctionId]: invalidReason ?? '' }));
    if (invalidGrade || invalidReason) {
      afterNextRender(
        () =>
          [...this.host.nativeElement.querySelectorAll<HTMLElement>('[data-correction]')]
            .find(card => card.dataset['correction'] === item.correctionId)
            ?.querySelector<HTMLElement>('[aria-invalid="true"]')
            ?.focus(),
        { injector: this.injector },
      );
      return;
    }
    this.submitting.set(item.correctionId);
    this.notice.set(false);
    this.expired.set(false);
    this.failed.set(false);
    this.service
      .settle(item.correctionId, toStoredCents(typedCents(typed), item.gradeScale) / 100, reason)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.submitting.set(null)),
      )
      .subscribe({
        next: () => {
          if (challengeId !== this.challengeId()) return;
          this.typed.update(({ [item.correctionId]: _sent, ...rest }) => rest);
          this.reasons.update(({ [item.correctionId]: _sent, ...rest }) => rest);
          this.notice.set(true);
          this.resource.reload();
          if (this.selected()?.correctionId === item.correctionId) this.history.reload();
        },
        error: (error: unknown) => {
          if (challengeId !== this.challengeId()) return;
          if (challengeErrorStatus(error) === 409) {
            this.expired.set(true);
            afterNextRender(() => this.expiredNotice()?.nativeElement.focus(), {
              injector: this.injector,
            });
          } else {
            this.failed.set(true);
          }
        },
      });
  }

  openBulkDrawer(): void {
    if (this.bulkDisabled()) return;
    this.bulkDrawerOpen.set(true);
    this.bulkMode.set('FULL_SCORE');
    this.bulkGrade.set('');
    this.bulkReason.set('');
    this.bulkSubmitting.set(false);
    this.bulkProgressCurrent.set(0);
    this.bulkProgressTotal.set(this.filteredItems().length);
    this.bulkDone.set(false);
    this.bulkResult.set(null);
    this.bulkBatchError.set(null);
    this.bulkRemainingIds.set(null);
    this.bulkGradeErrorMsg.set('');
    this.bulkReasonErrorMsg.set('');
  }

  openBulkModal(): void {
    this.openBulkDrawer();
  }

  closeBulkDrawer(): void {
    if (this.bulkSubmitting()) return;
    this.bulkDrawerOpen.set(false);
  }

  closeBulkModal(): void {
    this.closeBulkDrawer();
  }

  setBulkMode(value: string | undefined): void {
    if (value === 'FULL_SCORE' || value === 'ZERO') {
      this.bulkMode.set(value);
      this.bulkGradeErrorMsg.set('');
    } else if (value === 'POINTS' && !this.hasDivergentMax()) {
      this.bulkMode.set(value);
      this.bulkGradeErrorMsg.set('');
    }
  }

  setBulkGrade(value: string): void {
    this.bulkGrade.set(value);
    this.bulkGradeErrorMsg.set('');
  }

  setBulkReason(value: string): void {
    this.bulkReason.set(value);
    this.bulkReasonErrorMsg.set('');
  }

  confirmBulk(): void {
    if (this.bulkSubmitting() || this.bulkDone()) return;
    const items = this.filteredItems();
    if (items.length === 0) return;

    const contentId = this.contentId();
    const questionId = this.selectedQuestionId();
    if (!contentId || questionId === null) return;

    const mode = this.bulkMode();
    let pointsValue: number | null = null;

    if (mode === 'POINTS') {
      if (this.hasDivergentMax()) {
        this.bulkGradeErrorMsg.set(this.i18n.t('rectifyAnswers.bulk.divergentMaxWarning'));
        return;
      }
      const gradeErr = bulkGradeError(this.i18n, this.bulkGrade(), items);
      this.bulkGradeErrorMsg.set(gradeErr ?? '');
      if (gradeErr) {
        afterNextRender(
          () => {
            this.host.nativeElement
              .querySelector<HTMLElement>('generic-drawer [aria-invalid="true"]')
              ?.focus();
          },
          { injector: this.injector },
        );
        return;
      }
      const gradeScale = items[0]?.gradeScale ?? 100;
      pointsValue = toStoredCents(typedCents(this.bulkGrade()), gradeScale) / 100;
    } else {
      this.bulkGradeErrorMsg.set('');
    }

    const reasonErr = bulkReasonError(this.i18n, this.bulkReason());
    this.bulkReasonErrorMsg.set(reasonErr ?? '');
    if (reasonErr) {
      afterNextRender(
        () => {
          this.host.nativeElement
            .querySelector<HTMLElement>('generic-drawer [aria-invalid="true"]')
            ?.focus();
        },
        { injector: this.injector },
      );
      return;
    }

    const idsToProcess = this.bulkRemainingIds() ?? items.map(item => item.correctionId);
    this.executeBulk(contentId, questionId, idsToProcess, mode, pointsValue, this.bulkReason());
  }

  retryBulkRemaining(): void {
    if (this.bulkSubmitting() || this.bulkDone()) return;
    const contentId = this.contentId();
    const questionId = this.selectedQuestionId();
    const remaining = this.bulkRemainingIds();
    if (!contentId || questionId === null || !remaining || remaining.length === 0) return;

    let pointsValue: number | null = null;
    const mode = this.bulkMode();
    if (mode === 'POINTS') {
      const gradeScale = this.filteredItems()[0]?.gradeScale ?? 100;
      pointsValue = toStoredCents(typedCents(this.bulkGrade()), gradeScale) / 100;
    }

    this.executeBulk(contentId, questionId, remaining, mode, pointsValue, this.bulkReason());
  }

  private executeBulk(
    contentId: string,
    questionId: number,
    correctionIds: readonly string[],
    mode: BulkRectifyMode,
    points: number | null,
    reason: string,
  ): void {
    this.bulkSubmitting.set(true);
    this.bulkBatchError.set(null);
    const total = this.filteredItems().length;
    this.bulkProgressTotal.set(total);

    const alreadyCompleted = total - correctionIds.length;
    this.bulkProgressCurrent.set(alreadyCompleted);

    this.service
      .bulkRectify(
        { contentId, questionId, correctionIds, mode, points, reason },
        (completed, _batchTotal) => {
          this.bulkProgressCurrent.set(alreadyCompleted + completed);
        },
      )
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.bulkSubmitting.set(false)),
      )
      .subscribe({
        next: res => {
          const previousRes = this.bulkResult();
          const combined = previousRes
            ? {
                total: previousRes.total + res.total,
                updated: previousRes.updated + res.updated,
                unchanged: previousRes.unchanged + res.unchanged,
                failed: previousRes.failed + res.failed,
                results: [...previousRes.results, ...res.results],
              }
            : res;
          this.bulkResult.set(combined);
          this.bulkDone.set(true);
          this.bulkRemainingIds.set(null);
          this.resource.reload();
        },
        error: (err: unknown) => {
          const partial = err as Partial<BulkRectifyPartialFailure>;
          if (partial?.partialResponse) {
            const previousRes = this.bulkResult();
            const combined = previousRes
              ? {
                  total: previousRes.total + partial.partialResponse.total,
                  updated: previousRes.updated + partial.partialResponse.updated,
                  unchanged: previousRes.unchanged + partial.partialResponse.unchanged,
                  failed: previousRes.failed + partial.partialResponse.failed,
                  results: [...previousRes.results, ...partial.partialResponse.results],
                }
              : partial.partialResponse;
            this.bulkResult.set(combined);
            this.bulkRemainingIds.set(partial.remainingIds ?? null);
          }

          const httpStatus = challengeErrorStatus(partial?.cause ?? err);
          if (httpStatus === 400) {
            this.bulkBatchError.set(this.i18n.t('rectifyAnswers.bulk.batchErrorTooLarge'));
          } else {
            this.bulkBatchError.set(this.i18n.t('rectifyAnswers.bulk.batchNetworkError'));
          }
        },
      });
  }
}
