import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  Injector,
  input,
  signal,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';

import {
  GenericBackLink,
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericDisclosure,
  GenericEmptyState,
  GenericIcon,
  GenericInput,
  GenericModal,
  GenericProgress,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ComposeQuestionRequest } from '../../data-access/content-catalog.models';
import { ContentCatalogService } from '../../data-access/content-catalog.service';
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
  MultipleChoicePayload,
  TheoryItem,
  TheoryItemSummary,
  TheoryItemType,
  isTheoryItemType,
  parseBackendError,
} from '../../data-access/theory-bank.models';
import { TheoryBankService, bankPageRequest } from '../../data-access/theory-bank.service';
import { BankPagerComponent } from '../../ui/bank-pager/bank-pager.component';
import { TheoryQuestionViewComponent } from '../../ui/theory-question-view/theory-question-view.component';

/** A real bank question selected for the new content. */
export interface QuizSelection {
  key: string;
  item: TheoryItemSummary;
  pointsInput: string;
}

type PreviewErrorMap = Readonly<Record<number, boolean>>;
type PointsProblem = 'empty' | 'invalid' | 'notPositive' | null;

const ALL_TYPES = 'ALL';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POINTS_PATTERN = /^-?\d{1,3}([.,]\d{1,2})?$/;
const TOTAL_MISMATCH_KEY = 'content.points.total-mismatch';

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
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    GenericBackLink,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericDisclosure,
    GenericEmptyState,
    GenericIcon,
    GenericInput,
    GenericModal,
    GenericProgress,
    GenericSearchField,
    GenericSelect,
    GenericSpinner,
    GenericTitle,
    TPipe,
    BankPagerComponent,
    TheoryQuestionViewComponent,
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
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly title = inject(Title);
  private readonly i18n = inject(I18nPort);
  private readonly document = inject(DOCUMENT);
  private bankTrigger: HTMLElement | null = null;
  private bankWasOpen = false;
  private previousChallengeId: string | undefined;

  /** Engine challenge UUID bound by `/authoring/:challengeId`. */
  readonly challengeId = input<string>();
  readonly selected = signal<QuizSelection[]>([]);
  readonly bankModalOpen = signal(false);
  readonly bankType = signal<TheoryItemType | undefined>(undefined);
  readonly bankPage = signal(0);
  readonly bankSearch = signal('');
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly gradeScale = signal<GradeScale>(DEFAULT_GRADE_SCALE);
  readonly previewItems = signal<ReadonlyMap<number, TheoryItem>>(new Map());
  readonly previewLoading = signal<ReadonlySet<number>>(new Set());
  readonly previewErrors = signal<PreviewErrorMap>({});
  readonly openPreviews = signal<ReadonlySet<number>>(new Set());

  private readonly dragHandles = viewChildren('dragHandle', { read: ElementRef });

  readonly bank = this.httpService.resource<BankPage<TheoryItemSummary>>(() =>
    bankPageRequest({
      type: this.bankType(),
      page: this.bankPage(),
      size: BANK_PAGE_SIZE,
      q: this.bankSearch(),
    }),
  );

  readonly pageItems = computed(() => this.bank.value()?.content ?? []);
  readonly totalPages = computed(() => this.bank.value()?.totalPages ?? 0);
  readonly bankIsEmpty = computed(
    () => !this.bankType() && !this.bankSearch().trim() && this.bank.value()?.totalElements === 0,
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
    return this.totalCents() > this.fullScore() ? ('danger' as const) : ('gold' as const);
  });

  readonly gradeScaleOptions: GenericSelectOption[] = GRADE_SCALES.map(scale => ({
    value: String(scale),
    label: gradeScaleLabel(scale),
  }));

  readonly typeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: ALL_TYPES, label: this.i18n.t('myQuiz.bank.allTypes') },
      ...(
        [
          'MULTIPLE_CHOICE',
          'TRUE_FALSE',
          'MATCHING',
          'ORDERING',
          'OPEN_ANSWER',
        ] satisfies TheoryItemType[]
      ).map(type => ({ value: type, label: this.typeLabel(type) })),
    ];
  });

  readonly selectedTypeValue = computed(() => this.bankType() ?? ALL_TYPES);

  readonly disabledReason = computed(() => {
    this.i18n.lang();
    const id = this.challengeId()?.trim();
    if (!id || !UUID_PATTERN.test(id)) return this.i18n.t('myQuiz.validation.missingChallenge');
    if (this.selected().length === 0) return this.i18n.t('myQuiz.validation.noQuestions');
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

  readonly canSave = computed(() => this.disabledReason() === null);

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
    effect(() => {
      const open = this.bankModalOpen();
      if (open && !this.bankWasOpen) {
        afterNextRender(() => this.focusBankModal(), { injector: this.injector });
      } else if (!open && this.bankWasOpen) {
        afterNextRender(
          () => {
            this.bankTrigger?.focus();
            this.bankTrigger = null;
          },
          { injector: this.injector },
        );
      }
      this.bankWasOpen = open;
    });
  }

  openBank(): void {
    this.bankTrigger = this.document.activeElement as HTMLElement | null;
    this.bankModalOpen.set(true);
  }

  closeBank(): void {
    this.bankModalOpen.set(false);
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.bankModalOpen() || event.key !== 'Tab') return;
    const focusable = this.bankFocusableElements();
    if (!focusable.length) return;
    const active = this.document.activeElement;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!this.bankDialog()?.contains(active)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  createQuestion(): void {
    void this.router.navigate(['/challenges/theoretical/questions/new']);
  }

  editQuestion(item: TheoryItemSummary): void {
    void this.router.navigate(['/challenges/theoretical/questions', item.itemId, 'edit']);
  }

  onSearchChange(value: string): void {
    this.bankSearch.set(value);
    this.bankPage.set(0);
  }

  onTypeChange(value: string): void {
    this.bankType.set(isTheoryItemType(value) ? value : undefined);
    this.bankPage.set(0);
  }

  goToBankPage(page: number): void {
    this.bankPage.set(page);
  }

  isSelected(itemVersionId: number): boolean {
    return this.selected().some(selection => selection.item.itemVersionId === itemVersionId);
  }

  addItem(item: TheoryItemSummary): void {
    if (this.isSelected(item.itemVersionId)) return;
    this.selected.update(list => [
      ...list,
      { key: `bank-${item.itemVersionId}`, item, pointsInput: '' },
    ]);
  }

  removeItem(index: number): void {
    this.selected.update(list => list.filter((_, current) => current !== index));
  }

  setPoints(index: number, value: string): void {
    this.selected.update(list =>
      list.map((selection, current) =>
        current === index ? { ...selection, pointsInput: value } : selection,
      ),
    );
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

  onPreviewChange(item: TheoryItemSummary, open: boolean): void {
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

  modalityLabel(item: TheoryItemSummary): string {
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
    this.submitting.set(true);
    this.submitError.set(null);
    this.contentCatalog.compose(id, this.composeRequest(), this.gradeScale()).subscribe({
      next: () => {
        this.submitting.set(false);
        this.contentCatalog.reload();
        void this.router.navigate(['/challenges/theoretical/quizzes']);
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.submitError.set(
          this.totalMismatchMessage(error) ??
            ((error as HttpErrorResponse).error as { message?: string } | null)?.message ??
            this.i18n.t('myQuiz.save.genericError'),
        );
      },
    });
  }

  private loadPreview(item: TheoryItemSummary): void {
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

  private composeRequest(): ComposeQuestionRequest[] {
    return this.selected().map((selection, index) => ({
      itemVersionId: selection.item.itemVersionId,
      orden: index + 1,
      puntaje: toStoredCents(toCents(selection.pointsInput), this.gradeScale()) / 100,
    }));
  }

  private bankDialog(): HTMLElement | null {
    return this.document.querySelector<HTMLElement>('generic-modal [role="dialog"]');
  }

  private bankFocusableElements(): HTMLElement[] {
    const dialog = this.bankDialog();
    if (!dialog) return [];
    return Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter(element => element.tabIndex >= 0 && element.getClientRects().length > 0);
  }

  private focusBankModal(): void {
    const dialog = this.bankDialog();
    const target = this.bankFocusableElements()[0] ?? dialog;
    target?.focus();
  }

  private resetComposition(): void {
    this.selected.set([]);
    this.bankModalOpen.set(false);
    this.submitting.set(false);
    this.submitError.set(null);
    this.gradeScale.set(DEFAULT_GRADE_SCALE);
    this.previewItems.set(new Map());
    this.previewLoading.set(new Set());
    this.previewErrors.set({});
    this.openPreviews.set(new Set());
  }

  private totalMismatchMessage(error: unknown): string | null {
    const { fieldErrors } = parseBackendError(error);
    if (fieldErrors['puntaje'] !== TOTAL_MISMATCH_KEY) return null;
    const sum = fieldErrors['suma'];
    if (sum === undefined)
      return this.i18n.t('myQuiz.save.totalMismatch', { total: this.fullScoreLabel() });
    const cents = toScaleCents(toCents(sum) / 100, this.gradeScale());
    const amount = formatCents(Math.abs(this.fullScore() - cents));
    return this.i18n.t(
      cents < this.fullScore() ? 'myQuiz.save.backendMissing' : 'myQuiz.save.backendOver',
      { sum: formatCents(cents), total: this.fullScoreLabel(), amount },
    );
  }
}
