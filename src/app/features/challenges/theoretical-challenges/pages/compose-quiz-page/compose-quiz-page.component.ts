import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import {
  catchError,
  concatMap,
  from,
  Subscription,
  switchMap,
  tap,
  throwError,
  toArray,
} from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericModal,
  GenericSelectOption,
  GenericStep,
  GenericStepper,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { readChallengeAuthoringContext } from '../../../utils/challenge-authoring-context.util';
import {
  ComposeQuestionRequest,
  LevelKind,
  NavigationMode,
  PresentationMode,
} from '../../data-access/content-catalog.models';
import { ContentCatalogService } from '../../data-access/content-catalog.service';
import {
  COMPOSE_STEPS,
  ComposeStepId,
  MODE_STEP,
  POINTS_STEP,
  QUESTIONS_STEP,
  REVIEW_STEP,
} from '../../data-access/compose-steps';
import {
  DEFAULT_GRADE_SCALE,
  GRADE_SCALES,
  GradeScale,
  convertScaleCents,
  formatCents,
  fullScoreCents,
  gradeScaleLabel,
  gradeScaleOf,
  toScaleCents,
  toStoredCents,
} from '../../data-access/grade-scale';
import {
  BANK_PAGE_SIZE,
  BankPage,
  FieldErrors,
  MultipleChoicePayload,
  THEORY_ITEM_TYPES,
  TheoryItem,
  TheoryItemBase,
  TheoryItemRequest,
  TheoryItemSummary,
  TheoryItemType,
  WIZARD_ARCADE_KEY,
  hasBackendProblem,
  isTheoryItemType,
  parseBackendError,
} from '../../data-access/theory-bank.models';
import { ChallengeWorldService } from '../../data-access/roadmap-world';
import { statementText } from '../../data-access/statement-code';
import { TheoryBankService, bankPageRequest } from '../../data-access/theory-bank.service';
import { MechanicKey, mechanicOf } from '../../ui/arcade-walkway/mechanic-labels';
import { QuizBankDrawerComponent } from '../../ui/quiz-selection-card/quiz-bank-drawer.component';
import { QuizBankDrawerItem } from '../../ui/quiz-selection-card/quiz-bank-drawer.models';
import { QuizInlineCreatorComponent } from '../../ui/quiz-inline-creator/quiz-inline-creator.component';
import { QuizModeStepComponent } from '../../ui/quiz-mode-step/quiz-mode-step.component';
import {
  QuizPointsRow,
  QuizPointsStepComponent,
} from '../../ui/quiz-points-step/quiz-points-step.component';
import {
  QuizReviewQuestion,
  QuizReviewStepComponent,
} from '../../ui/quiz-review-step/quiz-review-step.component';
import { QuizNavigatorComponent } from '../../ui/quiz-navigator/quiz-navigator.component';
import { QuizNavigatorItem } from '../../ui/quiz-navigator/quiz-navigator.models';
import { QuizScoreSummaryComponent } from '../../ui/quiz-score-summary/quiz-score-summary.component';
import {
  EDITABLE_THEORY_ITEM_TYPES,
  TheoryItemFormComponent,
  isEditableTheoryItemType,
  joinPositions,
} from '../../ui/theory-item-form/theory-item-form.component';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { QuizSelectionCardComponent } from '../../ui/quiz-selection-card/quiz-selection-card.component';
import {
  DraftSelection,
  QuizSelection,
} from '../../ui/quiz-selection-card/quiz-selection-card.models';

export type { QuizSelection } from '../../ui/quiz-selection-card/quiz-selection-card.models';

interface DraftSaveError {
  draftKey: string;
  error: unknown;
}

/**
 * Where the professor asked to go while the composition is unsaved. `route` is
 * a navigation started outside the page (sidebar, navbar, browser Back) that
 * the route guard held back.
 */
type PendingNavigation =
  | { kind: 'back' }
  | { kind: 'create' }
  | { kind: 'edit'; itemId: number }
  | { kind: 'route'; url: string }
  | null;

type PreviewErrorMap = Readonly<Record<number, boolean>>;
type PointsProblem = 'empty' | 'invalid' | 'notPositive' | null;

const ALL_TYPES = 'ALL';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POINTS_PATTERN = /^-?\d{1,3}([.,]\d{1,2})?$/;
const TOTAL_MISMATCH_KEY = 'content.points.total_mismatch';
export const MAX_DRAFTS_PER_ADD = 20;

const isDraftSaveError = (value: unknown): value is DraftSaveError =>
  typeof value === 'object' && value !== null && 'draftKey' in value;

const toCents = (raw: string): number => {
  const parsed = Number(raw.replace(',', '.'));
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
};

const pointsProblem = (raw: string): PointsProblem => {
  const trimmed = raw.trim();
  if (!trimmed) return 'empty';
  if (!POINTS_PATTERN.test(trimmed)) return 'invalid';
  return toCents(trimmed) <= 0 ? 'notPositive' : null;
};

@Component({
  selector: 'app-compose-quiz-page',
  imports: [
    OverlayFocusDirective,
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericModal,
    GenericStepper,
    GenericTitle,
    TPipe,
    QuizBankDrawerComponent,
    QuizInlineCreatorComponent,
    QuizModeStepComponent,
    QuizNavigatorComponent,
    QuizPointsStepComponent,
    QuizReviewStepComponent,
    QuizScoreSummaryComponent,
    QuizSelectionCardComponent,
  ],
  templateUrl: './compose-quiz-page.component.html',
  styleUrl: './compose-quiz-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComposeQuizPageComponent {
  private readonly httpService = inject(HttpGenericService);
  private readonly contentCatalog = inject(ContentCatalogService);
  private readonly bankService = inject(TheoryBankService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly title = inject(Title);
  private readonly i18n = inject(I18nPort);
  private previousChallengeId: string | undefined;
  private draftSequence = 0;
  /** The save in flight, kept so it can be cancelled when the composition is abandoned. */
  private saveSubscription: Subscription | undefined;
  /** Set while a navigation the professor already confirmed (or a finished save) leaves the page. */
  private leaveConfirmed = false;

  /** Engine challenge UUID bound by `/authoring/:challengeId`. */
  readonly challengeId = input<string>();
  /** Query string of the authoring entry, which carries the course context the page returns to. */
  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  /** Safe URL a course entry returns to; missing or unsafe values keep the standalone targets. */
  readonly authoringReturnUrl = computed(
    () => readChallengeAuthoringContext(this.queryParams()).returnUrl,
  );
  readonly selected = signal<QuizSelection[]>([]);
  readonly inlineCreatorOpen = signal(false);
  readonly pendingDraftType = signal<TheoryItemType | ''>('');
  readonly draftTypeReset = signal(0);
  readonly quantityInput = signal('1');
  readonly expandedDrafts = signal<ReadonlySet<string>>(new Set());
  readonly draftErrors = signal<Readonly<Record<string, FieldErrors>>>({});
  readonly pendingNavigation = signal<PendingNavigation>(null);
  readonly bankModalOpen = signal(false);
  readonly bankType = signal<TheoryItemType | undefined>(undefined);
  readonly bankPage = signal(0);
  readonly bankSearch = signal('');
  readonly bankSearchInput = signal('');
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly gradeScale = signal<GradeScale>(DEFAULT_GRADE_SCALE);
  readonly previewItems = signal<ReadonlyMap<number, TheoryItem>>(new Map());
  readonly previewLoading = signal<ReadonlySet<number>>(new Set());
  readonly previewErrors = signal<PreviewErrorMap>({});
  readonly openPreviews = signal<ReadonlySet<number>>(new Set());

  /** How the student sees the quiz (HU74): classic unless the professor picks the arcade mode. */
  readonly presentationMode = signal<PresentationMode>('CLASSIC');
  /** Whether the student can go back to answered questions, in every mode (HU74). */
  readonly navigation = signal<NavigationMode>('FREE');
  /** The shape of the arcade level (HU74); only shown in the arcade mode. */
  readonly levelKind = signal<LevelKind>('WALKWAY');
  /** Whether the content is an arcade one, which adds the level and the mechanics (HU74). */
  readonly isArcade = computed(() => this.presentationMode() === 'ARCADE');
  /**
   * Whether a chosen question is an open answer. In the arcade mode the student
   * writes it at the lectern, but the professor corrects it by hand (HU13), so
   * the arcade notice warns about it.
   */
  readonly hasOpenAnswers = computed(() =>
    this.selected().some(
      selection =>
        (selection.kind === 'draft' ? selection.type : selection.item.type) === 'OPEN_ANSWER',
    ),
  );
  /**
   * The roadmap world of the challenge, which decides the arcade scene: the
   * professor does not choose it (HU74).
   */
  protected readonly worlds = inject(ChallengeWorldService);
  /** Names and hints of the mechanics, for the badges of the chosen questions (HU74). */

  /** Options of the navigation selector, "free" first (HU74). */
  readonly navigationOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'FREE', label: this.i18n.t('myQuiz.mode.navigationFree') },
      { value: 'FORWARD_ONLY', label: this.i18n.t('myQuiz.mode.navigationForward') },
    ];
  });

  /** What the navigation mode picked does, shown under its selector (HU74). */
  readonly navigationHint = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.navigation() === 'FREE'
        ? 'myQuiz.mode.navigationFreeHint'
        : 'myQuiz.mode.navigationForwardHint',
    );
  });

  /**
   * Options of the level selector. The tower is listed but disabled: the game
   * does not build it yet (HU74).
   */
  readonly levelKindOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'WALKWAY', label: this.i18n.t('myQuiz.mode.walkway') },
      { value: 'TOWER', label: this.i18n.t('myQuiz.mode.towerSoon'), disabled: true },
    ];
  });

  private readonly dragHandles = viewChildren('dragHandle', { read: ElementRef });
  private readonly selectedCards = viewChildren(QuizSelectionCardComponent);
  private readonly questionList = viewChild<ElementRef<HTMLElement>>('questionList');

  readonly draftTypeOptions: GenericSelectOption[] = EDITABLE_THEORY_ITEM_TYPES.map(type => ({
    value: type,
    label: this.typeLabel(type),
  }));

  readonly quantity = computed(() => {
    const raw = this.quantityInput().trim();
    const parsed = Number(raw);
    return /^\d+$/.test(raw) && parsed >= 1 && parsed <= MAX_DRAFTS_PER_ADD ? parsed : null;
  });
  readonly quantityError = computed(() =>
    this.quantity() === null
      ? this.i18n.t('myQuiz.inline.quantityError', { max: MAX_DRAFTS_PER_ADD })
      : '',
  );

  readonly bank = this.httpService.resource<BankPage<TheoryItemSummary>>(() =>
    bankPageRequest({
      type: this.bankType(),
      page: this.bankPage(),
      size: BANK_PAGE_SIZE,
      q: this.bankSearch(),
    }),
  );

  /**
   * Last successfully fetched page of bank items.
   * Angular's `httpResource` clears its `value` (and `hasValue()` drops to false)
   * whenever request parameters change. Preserving the last known good page
   * across refetches prevents the modal from tearing down the list and flashing
   * the spinner on sub-second queries.
   */
  readonly lastBankPage = linkedSignal<
    BankPage<TheoryItemSummary> | undefined,
    BankPage<TheoryItemSummary> | undefined
  >({
    source: () => (this.bank.hasValue() ? this.bank.value() : undefined),
    computation: (current, prev) => current ?? prev?.value,
  });

  readonly pageItems = computed(() => this.lastBankPage()?.content ?? []);
  readonly bankDrawerItems = computed<readonly QuizBankDrawerItem[]>(() =>
    this.pageItems().map(summary => ({
      summary,
      typeLabel: this.typeLabel(summary.type),
      modalityLabel: this.modalityLabel(summary),
      added: this.isSelected(summary.itemVersionId),
      previewOpen: this.isPreviewOpen(summary.itemVersionId),
      previewLoading: this.previewIsLoading(summary.itemVersionId),
      previewError: this.previewHasError(summary.itemVersionId),
      preview: this.previewOf(summary.itemVersionId) ?? null,
    })),
  );
  readonly totalPages = computed(() => this.lastBankPage()?.totalPages ?? 0);
  readonly bankIsEmpty = computed(
    () => !this.bankType() && !this.bankSearch().trim() && this.lastBankPage()?.totalElements === 0,
  );
  readonly gradeScaleValue = computed(() => String(this.gradeScale()));
  readonly fullScore = computed(() => fullScoreCents(this.gradeScale()));
  readonly fullScoreLabel = computed(() => formatCents(this.fullScore()));
  readonly totalCents = computed(() =>
    this.selected().reduce((sum, selection) => sum + toCents(selection.pointsInput), 0),
  );
  readonly totalLabel = computed(() => formatCents(this.totalCents()));
  readonly progressTone = computed(() => {
    if (this.totalCents() === this.fullScore()) return 'success' as const;
    return this.totalCents() > this.fullScore() ? ('danger' as const) : ('secondary' as const);
  });

  readonly activeQuestionIndex = signal<number | null>(null);
  private highlightTimeout: ReturnType<typeof setTimeout> | null = null;

  readonly navigatorItems = computed<QuizNavigatorItem[]>(() =>
    this.selected().map((selection, index) => {
      const statement =
        this.draftStatement(selection.key) ||
        (selection.kind === 'draft' ? '' : statementText(selection.item.statement));
      const isComplete = this.isItemComplete(selection);
      const type = selection.kind === 'draft' ? selection.type : selection.item.type;
      return {
        index,
        key: selection.key,
        statement,
        type,
        typeLabel: this.typeLabel(type),
        kind: selection.kind,
        isComplete,
        points: selection.pointsInput,
        hasPointsError: this.pointsFieldError(selection.pointsInput) !== null,
      };
    }),
  );

  readonly gradeScaleOptions: GenericSelectOption[] = GRADE_SCALES.map(scale => ({
    value: String(scale),
    label: gradeScaleLabel(scale),
  }));

  readonly typeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: ALL_TYPES, label: this.i18n.t('myQuiz.bank.allTypes') },
      ...THEORY_ITEM_TYPES.map(type => ({ value: type, label: this.typeLabel(type) })),
    ];
  });

  readonly selectedTypeValue = computed(() => this.bankType() ?? ALL_TYPES);

  /** Why the questions step is not done yet; null once every chosen question is complete. */
  readonly questionsProblem = computed(() => {
    this.i18n.lang();
    if (this.selected().length === 0) return this.i18n.t('myQuiz.validation.noQuestions');
    const incomplete = this.selected().flatMap((selection, index) =>
      !this.isItemComplete(selection) ? [index + 1] : [],
    );
    return incomplete.length
      ? this.i18n.t('myQuiz.inline.incomplete', { positions: joinPositions(this.i18n, incomplete) })
      : null;
  });

  /** Why the points step is not done yet; null once the points add up to the full score. */
  readonly pointsProblemReason = computed(() => {
    this.i18n.lang();
    const problems = this.selected().reduce(
      (found, selection, index) => {
        const problem = pointsProblem(selection.pointsInput);
        if (problem) found[problem].push(index + 1);
        return found;
      },
      { empty: [], invalid: [], notPositive: [] } as Record<Exclude<PointsProblem, null>, number[]>,
    );
    if (problems.empty.length)
      return this.i18n.t('myQuiz.validation.missingPoints', {
        positions: problems.empty.join(', '),
      });
    if (problems.invalid.length)
      return this.i18n.t('myQuiz.validation.invalidPoints', {
        positions: problems.invalid.join(', '),
      });
    if (problems.notPositive.length)
      return this.i18n.t('myQuiz.validation.positivePoints', {
        positions: problems.notPositive.join(', '),
      });
    if (this.totalCents() < this.fullScore())
      return this.i18n.t('myQuiz.validation.pointsMissing', {
        amount: formatCents(this.fullScore() - this.totalCents()),
        total: this.fullScoreLabel(),
      });
    if (this.totalCents() > this.fullScore())
      return this.i18n.t('myQuiz.validation.pointsOver', {
        amount: formatCents(this.totalCents() - this.fullScore()),
        total: this.fullScoreLabel(),
      });
    return null;
  });

  readonly disabledReason = computed(() => {
    this.i18n.lang();
    const id = this.challengeId()?.trim();
    if (!id || !UUID_PATTERN.test(id)) return this.i18n.t('myQuiz.validation.missingChallenge');
    return this.questionsProblem() ?? this.pointsProblemReason();
  });

  readonly canSave = computed(() => this.disabledReason() === null);

  /** The step of the composition on screen. */
  readonly currentStep = signal(MODE_STEP);

  /** Id of the step on screen, which the template uses to show its panel. */
  readonly currentStepId = computed<ComposeStepId>(() => COMPOSE_STEPS[this.currentStep()]);

  /**
   * The steps for the stepper. A step is locked while an earlier one is not done, so the
   * professor can always go back but never skip a step that still has a problem.
   */
  readonly steps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    return COMPOSE_STEPS.map((id, index) => ({
      id,
      label: this.i18n.t(`myQuiz.steps.${id}`),
      locked: !this.canEnter(index),
    }));
  });

  /** Why the professor cannot leave the step on screen forward; null when they can. */
  readonly stepProblem = computed(() => this.problemOf(this.currentStep()));

  readonly isFirstStep = computed(() => this.currentStep() === MODE_STEP);
  readonly isLastStep = computed(() => this.currentStep() === REVIEW_STEP);

  /** The chosen questions with their points, for the points step. */
  readonly pointsRows = computed<QuizPointsRow[]>(() =>
    this.navigatorItems().map(item => ({
      key: item.key,
      position: item.index + 1,
      statement: item.statement || this.i18n.t('myQuiz.inline.untitled'),
      typeLabel: item.typeLabel,
      points: item.points,
      error: this.pointsFieldError(item.points),
    })),
  );

  /** The chosen questions as the review lists them. */
  readonly reviewQuestions = computed<QuizReviewQuestion[]>(() =>
    this.pointsRows().map(({ key, position, statement, typeLabel, points }) => ({
      key,
      position,
      statement,
      typeLabel,
      points,
    })),
  );

  readonly modeLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t(`myQuiz.review.modes.${this.presentationMode()}`);
  });

  readonly navigationLabel = computed(
    () => this.navigationOptions().find(option => option.value === this.navigation())?.label ?? '',
  );

  /** The level picked, which only an arcade quiz has. */
  readonly levelLabel = computed(() =>
    this.isArcade()
      ? (this.levelKindOptions().find(option => option.value === this.levelKind())?.label ?? null)
      : null,
  );

  readonly scaleLabel = computed(() => gradeScaleLabel(this.gradeScale()));

  constructor() {
    effect(() => {
      this.i18n.lang();
      this.title.setTitle(this.i18n.t('myQuiz.title'));
    });
    effect(() => {
      const id = this.challengeId();
      if (this.previousChallengeId === undefined) {
        this.previousChallengeId = id;
        return;
      }
      if (id === this.previousChallengeId) return;
      this.previousChallengeId = id;
      this.resetComposition();
    });
    // The arcade badges need every bank question's payload, which the listing leaves out (HU74).
    effect(() => {
      const selections = this.selected();
      if (!this.isArcade()) return;
      untracked(() => {
        for (const selection of selections) {
          if (selection.kind === 'bank') this.loadPreview(selection.item);
        }
      });
    });
    this.destroyRef.onDestroy(() => {
      this.cancelSave();
      if (this.highlightTimeout) {
        clearTimeout(this.highlightTimeout);
      }
    });
  }

  /** Moves to the next step, unless the one on screen still has a problem. */
  nextStep(): void {
    if (this.isLastStep() || this.stepProblem() !== null) return;
    this.goToStep(this.currentStep() + 1);
  }

  previousStep(): void {
    if (!this.isFirstStep()) this.goToStep(this.currentStep() - 1);
  }

  /**
   * Shows a step, from the stepper, the footer or the review. A step after one with a
   * problem stays locked.
   * @param index the step to show
   */
  goToStep(index: number): void {
    if (index === this.currentStep() || !this.canEnter(index)) return;
    this.currentStep.set(index);
    // Move the focus to the new step, so keyboard and screen reader users land on it.
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLElement>(`[data-step="${COMPOSE_STEPS[index]}"]`)
          ?.focus({ preventScroll: true }),
      { injector: this.injector },
    );
  }

  /**
   * Whether a step can be shown: every step before it has to be done.
   * @param index the step
   * @returns true when no earlier step has a problem
   */
  canEnter(index: number): boolean {
    for (let step = MODE_STEP; step < index; step++) {
      if (this.problemOf(step) !== null) return false;
    }
    return index >= MODE_STEP && index <= REVIEW_STEP;
  }

  onJumpToQuestion(index: number): void {
    this.activeQuestionIndex.set(index);
    if (this.highlightTimeout) {
      clearTimeout(this.highlightTimeout);
    }
    this.highlightTimeout = setTimeout(() => {
      this.activeQuestionIndex.set(null);
    }, 2200);

    const card = document.getElementById(`question-card-${index}`);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const focusable = card.querySelector<HTMLElement>('input, button, [tabindex="0"]');
      focusable?.focus({ preventScroll: true });
    }
  }

  openBank(): void {
    this.bankModalOpen.set(true);
  }

  closeBank(): void {
    this.bankModalOpen.set(false);
  }

  requestBack(): void {
    this.requestNavigation({ kind: 'back' });
  }

  createQuestion(): void {
    this.requestNavigation({ kind: 'create' });
  }

  editQuestion(item: TheoryItemBase): void {
    this.requestNavigation({ kind: 'edit', itemId: item.itemId });
  }

  confirmNavigation(): void {
    const pending = this.pendingNavigation();
    this.pendingNavigation.set(null);
    if (!pending) return;
    this.leaveWith(this.navigateTo(pending));
  }

  /**
   * Asked by the route guard before any navigation leaves the page. An unsaved
   * composition holds the navigation back and opens the same confirmation the
   * page's own Back, Create and Edit actions use; confirming resumes it.
   * @param targetUrl the URL the router was heading to
   * @returns true when the page can be left right away
   */
  canLeave(targetUrl: string): boolean {
    if (this.leaveConfirmed || this.selected().length === 0) return true;
    this.bankModalOpen.set(false);
    this.pendingNavigation.set({ kind: 'route', url: targetUrl });
    return false;
  }

  cancelNavigation(): void {
    this.pendingNavigation.set(null);
  }

  toggleInlineCreator(): void {
    this.inlineCreatorOpen.update(open => !open);
  }

  addDrafts(): void {
    const type = this.pendingDraftType();
    const count = this.quantity();
    if (type === '' || count === null || !isEditableTheoryItemType(type)) return;
    const drafts: DraftSelection[] = Array.from({ length: count }, () => ({
      kind: 'draft',
      key: `draft-${++this.draftSequence}`,
      type,
      pointsInput: '',
    }));
    // New questions go first, where the professor edits them without scrolling to the end.
    this.selected.update(list => [...drafts, ...list]);
    if (count === 1) this.expandedDrafts.update(open => new Set([...open, drafts[0].key]));
    afterNextRender(
      () => {
        const list = this.questionList()?.nativeElement;
        if (list) list.scrollTop = 0;
      },
      { injector: this.injector },
    );
    this.pendingDraftType.set('');
    this.quantityInput.set('1');
    this.draftTypeReset.update(value => value + 1);
    this.inlineCreatorOpen.set(false);
  }

  toggleEditor(selection: QuizSelection): void {
    if (selection.kind === 'bank') {
      const versionId = selection.item.itemVersionId;
      if (!this.previewItems().has(versionId) && !this.previewLoading().has(versionId)) {
        this.loadPreview(selection.item);
      }
    }
    this.toggleDraftEditor(selection.key);
  }

  toggleSelectionEditor(key: string): void {
    const selection = this.selected().find(candidate => candidate.key === key);
    if (selection) this.toggleEditor(selection);
  }

  toggleDraftEditor(key: string): void {
    this.expandedDrafts.update(open => {
      const next = new Set(open);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  isItemComplete(selection: QuizSelection): boolean {
    const form = this.formOf(selection.key);
    if (form) {
      return form.isComplete();
    }
    return selection.kind === 'bank';
  }

  selectionStatement(selection: QuizSelection): string {
    return (
      this.draftStatement(selection.key) ||
      (selection.kind === 'bank' ? statementText(selection.item.statement) : '')
    );
  }

  isExpanded(key: string): boolean {
    return this.expandedDrafts().has(key);
  }

  draftStatement(key: string): string {
    return this.formOf(key)?.statement().trim() ?? '';
  }

  /**
   * What a new question looks like to the student, built from what the professor typed, so
   * it gets the same preview as a bank question without asking the backend.
   * @param key the key of the new question
   * @returns the question to preview, or null before its form exists
   */
  draftPreview(key: string): TheoryItemRequest | null {
    return this.formOf(key)?.buildRequest() ?? null;
  }

  draftProblems(key: string): string[] {
    return this.formOf(key)?.problems() ?? [];
  }

  isDraftComplete(key: string): boolean {
    return this.formOf(key)?.isComplete() ?? false;
  }

  onBankSearchInput(value: string): void {
    this.bankSearchInput.set(value);
    if (!value.trim() && this.bankSearch()) {
      this.applyBankSearch('');
    }
  }

  applyBankSearch(query: string = this.bankSearchInput()): void {
    const trimmed = query.trim();
    this.bankSearchInput.set(trimmed);
    this.bankSearch.set(trimmed);
    this.bankPage.set(0);
  }

  clearBankSearch(): void {
    this.applyBankSearch('');
  }

  clearBankFilters(): void {
    this.bankSearchInput.set('');
    this.bankSearch.set('');
    this.bankType.set(undefined);
    this.bankPage.set(0);
  }

  onSearchChange(value: string): void {
    this.applyBankSearch(value);
  }

  onTypeChange(value: string): void {
    this.bankType.set(isTheoryItemType(value) ? value : undefined);
    this.bankPage.set(0);
  }

  goToBankPage(page: number): void {
    this.bankPage.set(page);
  }

  isSelected(itemVersionId: number): boolean {
    return this.selected().some(
      selection => selection.kind === 'bank' && selection.item.itemVersionId === itemVersionId,
    );
  }

  addItem(item: TheoryItemSummary): void {
    if (this.isSelected(item.itemVersionId)) return;
    this.selected.update(list => [
      ...list,
      { kind: 'bank', key: `bank-${item.itemVersionId}`, item, pointsInput: '' },
    ]);
  }

  removeItem(index: number): void {
    this.selected.update(list => list.filter((_, current) => current !== index));
  }

  removeSelection(key: string): void {
    const index = this.selected().findIndex(selection => selection.key === key);
    if (index >= 0) this.removeItem(index);
  }

  setPoints(index: number, value: string): void {
    this.selected.update(list =>
      list.map((selection, current) =>
        current === index ? { ...selection, pointsInput: value } : selection,
      ),
    );
  }

  setSelectionPoints(key: string, value: string): void {
    const index = this.selected().findIndex(selection => selection.key === key);
    if (index >= 0) this.setPoints(index, value);
  }

  pointsFieldError(raw: string): string {
    this.i18n.lang();
    const problem = pointsProblem(raw);
    return problem ? this.i18n.t(`myQuiz.pointsErrors.${problem}`) : '';
  }

  splitPointsEvenly(): void {
    const count = this.selected().length;
    if (!count) return;
    const base = Math.floor(this.fullScore() / count);
    const remainder = this.fullScore() - base * count;
    this.selected.update(list =>
      list.map((selection, index) => ({
        ...selection,
        pointsInput: formatCents(base + (index < remainder ? 1 : 0)),
      })),
    );
  }

  onGradeScaleChange(value: string): void {
    const previous = this.gradeScale();
    const next = gradeScaleOf(Number(value));
    if (next === previous) return;
    this.gradeScale.set(next);
    this.selected.update(list =>
      list.map(selection =>
        POINTS_PATTERN.test(selection.pointsInput.trim())
          ? {
              ...selection,
              pointsInput: formatCents(
                convertScaleCents(toCents(selection.pointsInput), previous, next),
              ),
            }
          : selection,
      ),
    );
  }

  /**
   * Chooses how the student can move between questions (HU74).
   * @param value the option picked: `FORWARD_ONLY` or `FREE`
   */
  onNavigationChange(value: string): void {
    this.navigation.set(value === 'FORWARD_ONLY' ? 'FORWARD_ONLY' : 'FREE');
  }

  /**
   * Chooses the shape of the arcade level (HU74).
   * @param value the option picked: `WALKWAY` or `TOWER`
   */
  onLevelKindChange(value: string): void {
    this.levelKind.set(value === 'TOWER' ? 'TOWER' : 'WALKWAY');
  }

  /**
   * The arcade mechanic a chosen question gets, for its badge. Null in the
   * classic mode, and while the payload is not known yet: a bank question
   * before its preview lands, or a new one before its form exists (HU74).
   * @param selection the chosen question
   * @returns the mechanic key, or null when there is no badge to show
   */
  arcadeMechanic(selection: QuizSelection): MechanicKey | null {
    if (!this.isArcade()) return null;
    const payload =
      selection.kind === 'draft'
        ? this.formOf(selection.key)?.buildRequest().payload
        : this.previewOf(selection.item.itemVersionId)?.payload;
    if (payload === undefined) return null;
    return mechanicOf({
      itemVersionId: selection.kind === 'bank' ? selection.item.itemVersionId : 0,
      statement: '',
      type: selection.kind === 'draft' ? selection.type : selection.item.type,
      points: 0,
      payload,
    });
  }

  dropQuestion(event: CdkDragDrop<QuizSelection[]>): void {
    if (event.previousIndex === event.currentIndex) return;
    const next = [...this.selected()];
    moveItemInArray(next, event.previousIndex, event.currentIndex);
    this.selected.set(next);
  }

  moveWithKeyboard(event: Event, index: number, offset: -1 | 1): void {
    event.preventDefault();
    const target = index + offset;
    if (target < 0 || target >= this.selected().length) return;
    const next = [...this.selected()];
    [next[index], next[target]] = [next[target], next[index]];
    this.selected.set(next);
    afterNextRender(
      () => (this.dragHandles()[target]?.nativeElement as HTMLElement | undefined)?.focus(),
      { injector: this.injector },
    );
  }

  onPreviewChange(item: TheoryItemBase, open: boolean): void {
    this.openPreviews.update(values => {
      const next = new Set(values);
      if (open) next.add(item.itemVersionId);
      else next.delete(item.itemVersionId);
      return next;
    });
    if (open) this.loadPreview(item);
  }

  isPreviewOpen(itemVersionId: number): boolean {
    return this.openPreviews().has(itemVersionId);
  }

  previewOf(itemVersionId: number): TheoryItem | undefined {
    return this.previewItems().get(itemVersionId);
  }

  previewIsLoading(itemVersionId: number): boolean {
    return this.previewLoading().has(itemVersionId);
  }

  previewHasError(itemVersionId: number): boolean {
    return this.previewErrors()[itemVersionId] ?? false;
  }

  modalityLabel(item: TheoryItemBase): string {
    this.i18n.lang();
    if (item.type === 'OPEN_ANSWER') return this.i18n.t('myQuiz.modalities.manual');
    const detail = this.previewOf(item.itemVersionId);
    if (item.type === 'MULTIPLE_CHOICE' && detail) {
      const payload = detail.payload as Partial<MultipleChoicePayload>;
      return this.i18n.t(
        payload.multipleAnswers ? 'myQuiz.modalities.multiple' : 'myQuiz.modalities.single',
      );
    }
    return this.i18n.t('myQuiz.modalities.automatic');
  }

  previewPoints(selection: QuizSelection): number | undefined {
    return pointsProblem(selection.pointsInput)
      ? undefined
      : toStoredCents(toCents(selection.pointsInput), this.gradeScale()) / 100;
  }

  typeLabel(type: TheoryItemType): string {
    this.i18n.lang();
    return this.i18n.t(`myQuiz.types.${type}`);
  }

  save(): void {
    const id = this.challengeId()?.trim();
    if (!this.canSave() || !id) return;
    const selections = this.selected().map(selection => ({ ...selection }));
    const gradeScale = this.gradeScale();

    interface FormOp {
      kind: 'create' | 'update';
      key: string;
      itemId?: number;
      request: TheoryItemRequest;
    }

    const formOps: FormOp[] = selections.flatMap((selection): FormOp[] => {
      const form = this.formOf(selection.key);
      if (!form) return [];
      if (selection.kind === 'draft') {
        return [{ kind: 'create', key: selection.key, request: form.buildRequest() }];
      }
      if (!form.dirty()) return [];
      return [
        {
          kind: 'update',
          key: selection.key,
          itemId: selection.item.itemId,
          request: form.buildRequest(),
        },
      ];
    });

    this.submitting.set(true);
    this.submitError.set(null);
    this.draftErrors.set({});
    this.cancelSave();
    this.saveSubscription = from(formOps)
      .pipe(
        concatMap(op => {
          const api$ =
            op.kind === 'create'
              ? this.bankService.createItem(op.request)
              : this.bankService.updateItem(op.itemId!, op.request);
          return api$.pipe(
            tap(item => this.replaceDraft(op.key, item)),
            catchError((error: unknown) =>
              throwError((): DraftSaveError => ({ draftKey: op.key, error })),
            ),
          );
        }),
        toArray(),
        switchMap(savedItems => {
          const savedByKey = new Map(formOps.map((op, index) => [op.key, savedItems[index]]));
          return this.contentCatalog.compose(
            id,
            this.composeRequest(selections, gradeScale, savedByKey),
            gradeScale,
            this.presentationMode(),
            this.navigation(),
            this.levelKind(),
          );
        }),
      )
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.contentCatalog.reload();
          // Only the composition that was saved may leave the page.
          if (this.challengeId()?.trim() !== id) return;
          const returnUrl = this.authoringReturnUrl();
          this.leaveWith(
            returnUrl
              ? this.router.navigateByUrl(returnUrl)
              : this.router.navigate(['/challenges/theoretical/quizzes']),
          );
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          if (isDraftSaveError(error)) {
            this.showDraftError(error);
            return;
          }
          const parsed = parseBackendError(this.i18n, error);
          this.submitError.set(
            this.totalMismatchMessage(error) ??
              this.wizardArcadeMessage(error) ??
              parsed.generalError ??
              this.i18n.t('myQuiz.save.genericError'),
          );
        },
      });
  }

  private loadPreview(item: TheoryItemBase): void {
    const id = item.itemVersionId;
    if (this.previewItems().has(id) || this.previewLoading().has(id)) return;
    this.previewLoading.update(values => new Set([...values, id]));
    this.previewErrors.update(values => ({ ...values, [id]: false }));
    this.bankService
      .getItem(item.itemId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: detail => {
          this.previewItems.update(values => new Map(values).set(id, detail));
          this.previewLoading.update(values => {
            const next = new Set(values);
            next.delete(id);
            return next;
          });
        },
        error: () => {
          this.previewLoading.update(values => {
            const next = new Set(values);
            next.delete(id);
            return next;
          });
          this.previewErrors.update(values => ({ ...values, [id]: true }));
        },
      });
  }

  private composeRequest(
    selections: QuizSelection[],
    gradeScale: GradeScale,
    savedByKey: ReadonlyMap<string, TheoryItemBase>,
  ): ComposeQuestionRequest[] {
    return selections.flatMap((selection, index) => {
      const item =
        savedByKey.get(selection.key) ?? (selection.kind === 'bank' ? selection.item : undefined);
      return item
        ? [
            {
              itemVersionId: item.itemVersionId,
              order: index + 1,
              points: toStoredCents(toCents(selection.pointsInput), gradeScale) / 100,
            },
          ]
        : [];
    });
  }

  /** Drops the save in flight, so its result no longer touches the page nor navigates. */
  private cancelSave(): void {
    this.saveSubscription?.unsubscribe();
    this.saveSubscription = undefined;
  }

  private navigateTo(target: Exclude<PendingNavigation, null>): Promise<boolean> {
    switch (target.kind) {
      case 'back': {
        // A course entry returns where it came from; standalone authoring keeps its hub.
        const returnUrl = this.authoringReturnUrl();
        return returnUrl
          ? this.router.navigateByUrl(returnUrl)
          : this.router.navigate(['/challenges']);
      }
      case 'create':
        return this.router.navigate(['/challenges/theoretical/questions/new']);
      case 'edit':
        return this.router.navigate(['/challenges/theoretical/questions', target.itemId, 'edit']);
      case 'route':
        return this.router.navigateByUrl(target.url);
    }
  }

  /** Lets one navigation through the leave guard, whatever its outcome. */
  private leaveWith(navigation: Promise<boolean>): void {
    this.leaveConfirmed = true;
    void navigation.finally(() => (this.leaveConfirmed = false));
  }

  private resetComposition(): void {
    this.cancelSave();
    this.selected.set([]);
    this.bankModalOpen.set(false);
    this.submitting.set(false);
    this.submitError.set(null);
    this.gradeScale.set(DEFAULT_GRADE_SCALE);
    this.previewItems.set(new Map());
    this.previewLoading.set(new Set());
    this.previewErrors.set({});
    this.openPreviews.set(new Set());
    this.expandedDrafts.set(new Set());
    this.draftErrors.set({});
    this.pendingNavigation.set(null);
    this.currentStep.set(MODE_STEP);
  }

  /**
   * The 422 of a wizard quiz composed in the arcade mode (HU74), translated.
   * @param error the error of the composition
   * @returns the message, or null when the error is another one
   */
  private wizardArcadeMessage(error: unknown): string | null {
    return hasBackendProblem(error, 'presentation_mode', WIZARD_ARCADE_KEY)
      ? this.i18n.t('myQuiz.save.wizardArcade')
      : null;
  }

  private totalMismatchMessage(error: unknown): string | null {
    const { fieldErrors } = parseBackendError(this.i18n, error);
    if (fieldErrors['points'] !== TOTAL_MISMATCH_KEY) return null;
    const sum = fieldErrors['sum'];
    if (sum === undefined)
      return this.i18n.t('myQuiz.save.totalMismatch', { total: this.fullScoreLabel() });
    const cents = toScaleCents(toCents(sum) / 100, this.gradeScale());
    const amount = formatCents(Math.abs(this.fullScore() - cents));
    return this.i18n.t(
      cents < this.fullScore() ? 'myQuiz.save.backendMissing' : 'myQuiz.save.backendOver',
      { sum: formatCents(cents), total: this.fullScoreLabel(), amount },
    );
  }

  private requestNavigation(target: Exclude<PendingNavigation, null>): void {
    this.pendingNavigation.set(target);
    if (this.selected().length === 0) this.confirmNavigation();
  }

  /**
   * What keeps the professor in a step. The game mode always has valid defaults, and the
   * review blocks saving, not leaving.
   */
  private problemOf(step: number): string | null {
    switch (step) {
      case QUESTIONS_STEP:
        return this.questionsProblem();
      case POINTS_STEP:
        return this.pointsProblemReason();
      case REVIEW_STEP:
        return this.disabledReason();
      default:
        return null;
    }
  }

  formOf(key: string): TheoryItemFormComponent | undefined {
    return this.selectedCards()
      .map(card => card.getForm())
      .find(form => form?.key() === key);
  }

  private replaceDraft(key: string, item: TheoryItemBase): void {
    this.selected.update(list =>
      list.map(selection =>
        selection.key === key
          ? {
              kind: 'bank',
              key: `bank-${item.itemVersionId}`,
              item,
              pointsInput: selection.pointsInput,
            }
          : selection,
      ),
    );
  }

  private showDraftError({ draftKey, error }: DraftSaveError): void {
    const parsed = parseBackendError(this.i18n, error);
    const position = this.selected().findIndex(selection => selection.key === draftKey) + 1;
    this.draftErrors.set({ [draftKey]: parsed.fieldErrors });
    this.expandedDrafts.update(open => new Set([...open, draftKey]));
    // The rejected question is edited in the questions step, so take the professor there.
    this.currentStep.set(QUESTIONS_STEP);
    this.submitError.set(
      this.i18n.t('myQuiz.inline.saveError', {
        position,
        reason:
          parsed.generalError ??
          parsed.fieldErrors['type'] ??
          this.i18n.t('myQuiz.inline.reviewFields'),
      }),
    );
  }
}
