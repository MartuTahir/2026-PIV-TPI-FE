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

import { GenericButton, GenericCallout, GenericModal, GenericText } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import { toNumber } from '../../data-access/attempt-feedback.rules';
import { GradeAdjustments, GradeChange, ReviewError } from '../../data-access/code-review.models';
import { integritySanction, readGradeDraft } from '../../data-access/grade-adjustment.rules';
import { GradeAdjustmentFormComponent } from '../grade-adjustment-form/grade-adjustment-form.component';

/** Failures of a grade request that have their own explanation. */
const ADJUST_KINDS = new Set(['validation', 'conflict', 'manualGrading', 'serviceDown', 'failed']);

/**
 * "Ajustar nota" for an attempt reviewed without the code viewer (an inline answer): the grade in
 * force, the button and the modal with the shared grade form. It follows the rules of the viewer's
 * own grade modal: a grade that waives the failed minimums is confirmed with a second click, the
 * modal closes when the request succeeds and keeps what was typed when it fails, and a failure
 * after the modal was closed shows next to the button. The page sends the grade.
 */
@Component({
  selector: 'app-grade-adjust-action',
  imports: [
    GenericButton,
    GenericCallout,
    GenericModal,
    GenericText,
    GradeAdjustmentFormComponent,
    OverlayFocusDirective,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './grade-adjust-action.component.html',
  styleUrl: './grade-adjust-action.component.css',
})
export class GradeAdjustActionComponent {
  private readonly i18n = inject(I18nPort);

  /** The grade in force and its revisions; null while they are not read. */
  readonly gradeAdjustments = input<GradeAdjustments | null>(null);
  /** A grade request is in flight. */
  readonly busy = input(false);
  /** The last failed request of the page; only a grade failure is shown here. */
  readonly error = input<ReviewError | null>(null);
  /** Emits the grade the teacher confirmed. */
  readonly adjust = output<GradeChange>();

  readonly opened = signal(false);
  readonly quality = signal('');
  readonly reason = signal('');
  readonly minimumsWaived = signal(false);
  /** Set while the confirmed grade is being sent, so its outcome closes the modal. */
  private sending = false;

  readonly currentQuality = computed(() => toNumber(this.gradeAdjustments()?.currentQuality));
  readonly requiredMinimumsMet = computed(
    () => this.gradeAdjustments()?.requiredMinimumsMet ?? null,
  );
  private readonly latestWaived = computed(
    () => this.gradeAdjustments()?.adjustments[0]?.minimumsWaived ?? false,
  );
  readonly draft = computed(() =>
    readGradeDraft(
      this.quality(),
      this.reason(),
      this.minimumsWaived() && this.requiredMinimumsMet() === false,
    ),
  );
  /** The teacher is shown what waiving the minimums means; any change to the grade asks again. */
  readonly waiverConfirming = linkedSignal({
    source: () => this.draft().change,
    computation: () => false,
  });
  readonly canConfirm = computed(() => this.draft().change !== null && !this.busy());

  /** "Nota vigente: 80 (revisión 2)" once a teacher confirmed one; nothing before. */
  /** The automatic 0 of the integrity sanction, while it is the grade in force. */
  readonly integrityGrade = computed(() => integritySanction(this.gradeAdjustments()));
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

  private readonly adjustError = computed(() => {
    const error = this.error();
    return error?.action === 'adjust' ? error : null;
  });
  /** The failure inside the open modal. */
  readonly modalNotice = computed(() => {
    const error = this.adjustError();
    return error && this.opened() ? errorKey(error) : null;
  });
  /** The failure of a grade whose modal is closed, next to the button. */
  readonly barNotice = computed(() => {
    const error = this.adjustError();
    return error && !this.opened() ? errorKey(error) : null;
  });

  /** Closes the modal and clears the grade once it was saved; keeps both when it failed. */
  private readonly settle = effect(() => {
    const busy = this.busy();
    const error = this.error();
    untracked(() => {
      if (busy || !this.sending) return;
      this.sending = false;
      if (error !== null) return;
      this.opened.set(false);
      this.quality.set('');
      this.reason.set('');
      this.minimumsWaived.set(false);
    });
  });

  open(): void {
    if (this.busy()) return;
    // A new grade starts with the waiver of the grade in force, as the viewer's modal does.
    if (!this.draft().touched) this.minimumsWaived.set(this.latestWaived());
    this.opened.set(true);
  }

  /** Cancel of the modal: what was typed is kept. */
  cancel(): void {
    this.opened.set(false);
  }

  confirm(): void {
    const change = this.draft().change;
    if (!change || this.busy()) return;
    if (change.minimumsWaived === true && !this.waiverConfirming()) {
      this.waiverConfirming.set(true);
      return;
    }
    this.sending = true;
    this.adjust.emit(change);
  }
}

/**
 * Translation of a failed grade request, as the code viewer words it.
 * @param error the failure
 * @returns the dictionary key
 */
function errorKey(error: ReviewError): string {
  return ADJUST_KINDS.has(error.kind)
    ? `practicalReview.code.review.errors.adjust.${error.kind}`
    : `practicalReview.code.review.errors.${error.kind}`;
}
