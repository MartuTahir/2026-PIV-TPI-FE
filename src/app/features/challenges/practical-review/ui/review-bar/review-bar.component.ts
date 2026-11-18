import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericConfirmModal,
  GenericModal,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { RegionalFormatService } from '../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import { toNumber } from '../../data-access/attempt-feedback.rules';
import {
  GradeAdjustments,
  GradeChange,
  PublishRequest,
  RectificationDraft,
  Regrade,
  ReviewError,
} from '../../data-access/code-review.models';
import { integritySanction, readGradeDraft } from '../../data-access/grade-adjustment.rules';
import { GradeAdjustmentFormComponent } from '../grade-adjustment-form/grade-adjustment-form.component';

/**
 * Teacher review bar: shows pending draft count, current grade / integrity notice, regrade action
 * and result, grade adjustment modal, and review publication modal.
 */
@Component({
  selector: 'app-review-bar',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericConfirmModal,
    GenericModal,
    GenericTextarea,
    GradeAdjustmentFormComponent,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './review-bar.component.html',
  styleUrl: './review-bar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewBarComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regional = inject(RegionalFormatService);

  readonly draftCount = input(0);
  /** A review request is in flight; the bar actions and modals wait for it. */
  readonly reviewBusy = input(false);
  /**
   * The teacher's draft was read and is current. Until then the draft may hold comments the bar
   * does not know about yet, and publishing would send them out under an "empty review" notice.
   */
  readonly reviewReady = input(false);
  /** Failure of the last review request, if any; the page clears it when a request starts. */
  readonly reviewError = input<ReviewError | null>(null);
  /** Latest re-correction of the newest published round with suggestions, if any (teacher only). */
  readonly regrade = input<Regrade | null>(null);
  /** A published round has a suggestion to apply, so there is something to re-grade. */
  readonly regradeAvailable = input(false);
  /** The feature is off (the back answers 404): neither the action nor its hint is shown. */
  readonly regradeHidden = input(false);
  /** There is no suggestion to apply yet, which is what the hint asks the teacher for. */
  readonly regradeNeedsSuggestion = input(true);
  /** The re-corrections are being read; a second request waits for that read. */
  readonly regradeBusy = input(false);
  /** The grade in force and its confirmed revisions (teacher only). */
  readonly gradeAdjustments = input<GradeAdjustments | null>(null);
  /** There is a published round or an inline review to attach a grade to. */
  readonly adjustAvailable = input(false);
  /** Unpublished rubric edits that will be published together with the review. */
  readonly rectificationDraft = input<RectificationDraft | null>(null);
  /** Whether the attempt allows per-criterion or per-dimension rubric rectification. */
  readonly rubricEditable = input(false);
  /** Whether Motor is currently processing a rectification request. */
  readonly rectificationPending = input(false);
  /** Counter incremented when the rubric editor asks to change only the total grade. */
  readonly totalGradeRequest = input(0);

  /** Publication of the draft with its optional summary. */
  readonly reviewPublish = output<PublishRequest>();
  /** The teacher confirms a grade for the attempt. */
  readonly gradeAdjust = output<GradeChange>();
  /** The teacher asks to re-grade the delivery with the suggestions of the newest round that has some. */
  readonly regradeRequest = output<void>();
  /** The teacher clicked "Adjust grade" while the rubric is editable. */
  readonly editRubricRequested = output<void>();
  /** The teacher confirmed discarding unpublished rubric edits to change only the total grade. */
  readonly discardRectification = output<void>();

  readonly publishOpen = signal(false);
  readonly publishSummary = signal('');
  /** Mandatory reason when publishing rubric score edits (separate from the student-facing summary). */
  readonly rectificationReason = signal('');
  readonly rectificationReasonTouched = signal(false);
  /** Whether the teacher waives failed minimums for a rubric rectification. */
  readonly rectificationWaived = signal(false);
  /** Confirmation modal to discard a typed total grade before editing the rubric. */
  readonly discardTotalOpen = signal(false);
  /** Confirmation modal to discard unpublished rubric edits before changing only the total grade. */
  readonly discardRubricOpen = signal(false);
  /** Destructive confirmation when a rubric rectification leaves a required minimum unmet. */
  readonly belowMinimumConfirmOpen = signal(false);
  /** The optional grade section, shared by the publish modal and the "adjust the grade" modal. */
  readonly adjustOpen = signal(false);
  readonly adjustQuality = signal('');
  readonly adjustReason = signal('');
  /** The teacher waives the failed required minimums with the grade. */
  readonly adjustWaived = signal(false);
  /** Action whose request is in flight, so the outcome closes the right surface. */
  private pending: 'publish' | 'adjust' | null = null;
  private lastTotalGradeRequest = 0;

  /** Whether the attempt met the required minimums of its plan; null when it has no such fact. */
  readonly requiredMinimumsMet = computed(
    () => this.gradeAdjustments()?.requiredMinimumsMet ?? null,
  );
  /** The grade in force waived the minimums, so a new grade starts with the waiver checked. */
  private readonly latestWaived = computed(
    () => this.gradeAdjustments()?.adjustments?.[0]?.minimumsWaived ?? false,
  );
  readonly gradeDraft = computed(() =>
    readGradeDraft(
      this.adjustQuality(),
      this.adjustReason(),
      this.adjustWaived() && this.requiredMinimumsMet() === false,
    ),
  );
  readonly hasRubricEdits = computed(() => {
    const draft = this.rectificationDraft();
    return (
      draft !== null && (draft.scores !== null || Object.keys(draft.criterionFeedback).length > 0)
    );
  });
  readonly hasScoreEdits = computed(() => this.rectificationDraft()?.scores != null);
  readonly effectiveRectificationWaived = computed(
    () => this.rectificationWaived() && this.requiredMinimumsMet() === false,
  );
  readonly rectificationReasonError = computed(() =>
    this.hasScoreEdits() &&
    this.rectificationReasonTouched() &&
    this.rectificationReason().trim() === ''
      ? this.i18n.t('practicalReview.code.review.rectification.reasonRequired')
      : '',
  );
  /**
   * The teacher asked to confirm a grade that waives the minimums and is shown what it means
   * before it is sent. Any change to the grade asks again.
   */
  readonly waiverConfirming = linkedSignal({
    source: () => ({
      grade: this.gradeDraft().change,
      waived: this.effectiveRectificationWaived(),
      reason: this.rectificationReason(),
    }),
    computation: () => false,
  });
  /** A grade that was started but is not valid yet: publishing waits for it or for it to be cleared. */
  private readonly gradeBlocked = computed(
    () => this.gradeDraft().touched && this.gradeDraft().change === null,
  );
  readonly canOpenAdjust = computed(
    () => !this.reviewBusy() && (this.rubricEditable() || this.adjustAvailable()),
  );
  /**
   * Comments are optional: a review can be published with only a summary, a grade, or nothing.
   * It still waits for the draft to be read, so the modal states what is really published.
   */
  readonly canPublish = computed(() => {
    if (!this.reviewReady() || this.reviewBusy() || this.rectificationPending()) return false;
    const draft = this.rectificationDraft();
    if (draft?.editingOpen || draft?.invalid) return false;
    return this.hasRubricEdits() || !this.gradeBlocked();
  });
  readonly canConfirmPublish = computed(
    () => this.canPublish() && (!this.hasScoreEdits() || this.rectificationReason().trim() !== ''),
  );
  readonly canAdjust = computed(() => this.gradeDraft().change !== null && !this.reviewBusy());
  readonly currentQuality = computed(() => toNumber(this.gradeAdjustments()?.currentQuality));
  readonly regradeQuality = computed(() => {
    const regrade = this.regrade();
    return regrade?.status === 'COMPLETED' ? toNumber(regrade.quality) : null;
  });
  /** The automatic 0 of the integrity sanction, while it is the grade in force. */
  readonly integrityGrade = computed(() => {
    const info = this.gradeAdjustments();
    return info?.adjustments ? integritySanction(info) : null;
  });
  /** "Grade in force: 80 (revision 2)" once a teacher confirmed one; nothing before. */
  readonly gradeLine = computed<string | null>(() => {
    const info = this.gradeAdjustments();
    const quality = this.currentQuality();
    if (!info || info.currentRevision < 2 || quality === null) return null;
    const key = this.latestWaived() ? 'lineWaived' : 'line';
    return this.i18n.t(`practicalReview.code.review.grade.${key}`, {
      quality,
      revision: info.currentRevision,
    });
  });
  /** "→ 68 estimada" when saved rubric score edits have an estimated total. */
  readonly estimatedScoreText = computed<string | null>(() => {
    const draft = this.rectificationDraft();
    if (
      !this.hasScoreEdits() ||
      draft?.estimatedScore === null ||
      draft?.estimatedScore === undefined
    ) {
      return null;
    }
    return this.i18n.t('practicalReview.code.review.rectification.estimated', {
      score: this.regional.number(draft.estimatedScore, '1.0-2'),
    });
  });
  /** Why rubric edits currently block publishing, shown in the bar status area. */
  readonly rubricPublishBlocker = computed<string | null>(() => {
    const draft = this.rectificationDraft();
    if (draft?.editingOpen) return 'practicalReview.code.review.rectification.editingOpen';
    if (draft?.invalid) return 'practicalReview.code.review.rectification.invalid';
    return null;
  });
  readonly regradePending = computed(() => this.regrade()?.status === 'PENDING');
  readonly canRegrade = computed(
    () =>
      this.regradeAvailable() &&
      !this.reviewBusy() &&
      !this.regradeBusy() &&
      !this.regradePending(),
  );
  /** What the last re-correction says, in one line for the review bar. */
  readonly regradeResult = computed<string | null>(() => {
    const regrade = this.regrade();
    if (!regrade) return null;
    switch (regrade.status) {
      case 'PENDING':
        return this.i18n.t('practicalReview.code.review.regrade.pending');
      case 'COMPLETED':
        return this.regradeCompleted(regrade);
      case 'NO_COMPILE':
        return this.i18n.t('practicalReview.code.review.regrade.noCompile');
      default:
        return this.i18n.t('practicalReview.code.review.regrade.error');
    }
  });
  readonly publishNotice = computed<string | null>(() => {
    const error = this.reviewError();
    return error?.action === 'publish' ? this.errorKey(error) : null;
  });
  readonly adjustNotice = computed<string | null>(() => {
    const error = this.reviewError();
    return error?.action === 'adjust' && this.adjustOpen() ? this.errorKey(error) : null;
  });
  /** Callout of the review bar: deletions, regrade failures, and any publish or adjust whose modal is closed. */
  readonly barNotice = computed<string | null>(() => {
    const error = this.reviewError();
    if (!error) return null;
    const publishClosed = error.action === 'publish' && !this.publishOpen();
    const adjustClosed = error.action === 'adjust' && !this.adjustOpen();
    return error.action === 'delete' || error.action === 'regrade' || publishClosed || adjustClosed
      ? this.errorKey(error)
      : null;
  });

  /** Settles the publish or adjust when its request ends: closes the modal, or keeps it on error. */
  private readonly settle = effect(() => {
    const busy = this.reviewBusy();
    const error = this.reviewError();
    untracked(() => {
      const action = this.pending;
      if (busy || action === null) return;
      this.pending = null;
      // The grade is asked after the review is published: if only that part failed, the review is
      // out and its modal closes, while the grade stays typed for a retry from "Ajustar nota".
      if (error === null || (action === 'publish' && error.action === 'adjust')) {
        this.finishPending(action, error === null);
      }
    });
  });

  /** Opens the total grade form when the rubric editor asks to change only the total grade. */
  private readonly totalGradeRequestEffect = effect(() => {
    const request = this.totalGradeRequest();
    if (request > 0 && request !== this.lastTotalGradeRequest) {
      this.lastTotalGradeRequest = request;
      untracked(() => this.handleTotalGradeRequest());
    }
  });

  openPublish(): void {
    if (!this.canPublish()) return;
    this.prefillWaiver();
    if (this.hasScoreEdits() && !this.rectificationReasonTouched()) {
      this.rectificationWaived.set(this.latestWaived());
    }
    this.publishOpen.set(true);
  }

  /** Cancel of the modal: the summary typed so far is kept. */
  cancelPublish(): void {
    this.publishOpen.set(false);
  }

  confirmPublish(): void {
    if (!this.canConfirmPublish() || this.askWaiver(false)) return;
    const draft = this.rectificationDraft();
    if (this.hasScoreEdits() && draft?.belowMinimum && !this.effectiveRectificationWaived()) {
      this.belowMinimumConfirmOpen.set(true);
      return;
    }
    this.emitPublish();
  }

  confirmBelowMinimum(): void {
    this.belowMinimumConfirmOpen.set(false);
    this.emitPublish();
  }

  cancelBelowMinimum(): void {
    this.belowMinimumConfirmOpen.set(false);
  }

  private emitPublish(): void {
    this.pending = 'publish';
    const summary = this.publishSummary().trim();
    if (this.hasRubricEdits()) {
      this.reviewPublish.emit({
        summary: summary === '' ? null : summary,
        adjustment: null,
        rectification: this.hasScoreEdits()
          ? {
              reason: this.rectificationReason().trim(),
              minimumsWaived: this.effectiveRectificationWaived(),
            }
          : { reason: '', minimumsWaived: false },
      });
      return;
    }
    this.reviewPublish.emit({
      summary: summary === '' ? null : summary,
      adjustment: this.gradeDraft().change,
    });
  }

  openAdjust(): void {
    if (this.reviewBusy()) return;
    if (this.rubricEditable()) {
      if (this.gradeDraft().touched) {
        this.discardTotalOpen.set(true);
        return;
      }
      this.editRubricRequested.emit();
      return;
    }
    if (!this.adjustAvailable()) return;
    this.prefillWaiver();
    this.adjustOpen.set(true);
  }

  confirmDiscardTotal(): void {
    this.discardTotalOpen.set(false);
    this.clearGradeDraft();
    this.editRubricRequested.emit();
  }

  cancelDiscardTotal(): void {
    this.discardTotalOpen.set(false);
  }

  private handleTotalGradeRequest(): void {
    if (this.reviewBusy()) return;
    const draft = this.rectificationDraft();
    if (this.hasRubricEdits() || draft?.editingOpen) {
      this.discardRubricOpen.set(true);
      return;
    }
    this.prefillWaiver();
    this.adjustOpen.set(true);
  }

  confirmDiscardRubric(): void {
    this.discardRubricOpen.set(false);
    this.discardRectification.emit();
    this.prefillWaiver();
    this.adjustOpen.set(true);
  }

  cancelDiscardRubric(): void {
    this.discardRubricOpen.set(false);
  }

  /** Cancel of the modal: what was typed is kept. */
  cancelAdjust(): void {
    this.adjustOpen.set(false);
  }

  confirmAdjust(): void {
    const change = this.gradeDraft().change;
    if (!change || this.reviewBusy() || this.askWaiver(true)) return;
    this.pending = 'adjust';
    this.gradeAdjust.emit(change);
  }

  /**
   * A grade that waives the minimums is sent on the second click: the first one shows what the
   * waiver does. Answers whether the request must wait for that confirmation.
   */
  private askWaiver(forAdjust: boolean): boolean {
    const waiving =
      !forAdjust && this.hasRubricEdits()
        ? this.hasScoreEdits() && this.effectiveRectificationWaived()
        : this.gradeDraft().change?.minimumsWaived === true;
    if (!waiving || this.waiverConfirming()) return false;
    this.waiverConfirming.set(true);
    return true;
  }

  /** A new grade starts like the one in force: waived when it waived the minimums. */
  private prefillWaiver(): void {
    if (!this.gradeDraft().touched) this.adjustWaived.set(this.latestWaived());
  }

  setPublishSummary(summary: string): void {
    this.publishSummary.set(summary);
  }

  setRectificationReason(reason: string): void {
    this.rectificationReason.set(reason);
    this.rectificationReasonTouched.set(true);
  }

  markRectificationReasonTouched(): void {
    this.rectificationReasonTouched.set(true);
  }

  pendingLabel(count: number): string {
    return this.i18n.t(
      count === 1
        ? 'practicalReview.code.review.pendingOne'
        : 'practicalReview.code.review.pendingMany',
      { count },
    );
  }

  /** "Grade with the suggestions: 72.5 / 100 · Not passed"; the verdict only when it is known. */
  private regradeCompleted(regrade: Regrade): string {
    const quality = toNumber(regrade.quality);
    const verdict =
      regrade.verdict === 'PASSED'
        ? 'passed'
        : regrade.verdict === 'NOT_PASSED' || regrade.verdict === 'FAILED'
          ? 'notPassed'
          : null;
    const base = this.i18n.t('practicalReview.code.review.regrade.completed', {
      quality: quality === null ? '—' : this.regional.number(quality, '1.0-2'),
    });
    return verdict === null
      ? base
      : `${base} · ${this.i18n.t(`practicalReview.code.review.regrade.verdict.${verdict}`)}`;
  }

  /** Translation of a failed review request, by its kind and, for a conflict, its action. */
  private errorKey(error: ReviewError): string {
    if (
      error.action === 'adjust' &&
      ['validation', 'conflict', 'manualGrading', 'serviceDown', 'failed'].includes(error.kind)
    ) {
      return `practicalReview.code.review.errors.adjust.${error.kind}`;
    }
    if (
      error.action === 'regrade' &&
      ['conflict', 'notFound', 'validation', 'serviceDown'].includes(error.kind)
    ) {
      return `practicalReview.code.review.errors.regrade.${error.kind}`;
    }
    if (error.kind === 'conflict') {
      return error.action === 'publish'
        ? 'practicalReview.code.review.errors.conflictPublish'
        : 'practicalReview.code.review.errors.conflictSave';
    }
    return `practicalReview.code.review.errors.${error.kind}`;
  }

  /** Runs when a request ends: closes its modal, or keeps it open on error. */
  private finishPending(action: 'publish' | 'adjust', clearGrade: boolean): void {
    if (action === 'publish') {
      this.publishOpen.set(false);
      this.publishSummary.set('');
      this.rectificationReason.set('');
      this.rectificationReasonTouched.set(false);
      this.rectificationWaived.set(false);
    } else {
      this.adjustOpen.set(false);
    }
    if (clearGrade) {
      this.clearGradeDraft();
    }
  }

  private clearGradeDraft(): void {
    this.adjustQuality.set('');
    this.adjustReason.set('');
    this.adjustWaived.set(false);
  }
}
