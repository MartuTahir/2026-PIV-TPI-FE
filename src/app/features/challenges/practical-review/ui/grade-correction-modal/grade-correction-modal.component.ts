import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericConfirmModal,
  GenericInput,
  GenericModal,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import { GradeChange } from '../../data-access/code-review.models';
import { readGradeDraft } from '../../data-access/grade-adjustment.rules';

const KEY = 'practicalReview.outcome.gradeCorrection';
const GRADE_KEY = 'practicalReview.code.review.grade';

/** Stands for the grade while the sentence around it is split. */
const GRADE_MARK = '@@grade@@';

type Confirming = 'waiver' | 'belowThreshold' | null;

/**
 * "Fix the grade": the professor disagrees with the grade the automatic correction gave and
 * writes another one with the reason. Saving publishes the global grade right away; the dialog
 * only emits the change and the page sends it. A failure shows inside the dialog, which stays open.
 */
@Component({
  selector: 'app-grade-correction-modal',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericConfirmModal,
    GenericInput,
    GenericModal,
    GenericTextarea,
    TPipe,
  ],
  templateUrl: './grade-correction-modal.component.html',
  styleUrl: './grade-correction-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradeCorrectionModalComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regional = inject(RegionalFormatService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly open = input(false);
  /** The grade the automatic correction gave. */
  readonly aiGrade = input<number | null>(null);
  /** Whether the attempt met the required minimums of its plan; null when it has no such fact. */
  readonly requiredMinimumsMet = input<boolean | null>(null);
  /** The grade needed to pass; a lower grade asks for a confirmation. */
  readonly passingThreshold = input<number | null>(null);
  /** The grade in force waived the minimums, so a new one starts with the waiver checked. */
  readonly waivedBefore = input(false);
  /** The request is in flight. */
  readonly busy = input(false);
  /** Translation key of the failure of the last request, when it failed. */
  readonly errorKey = input<string | null>(null);

  readonly save = output<GradeChange>();
  readonly cancelled = output<void>();
  readonly criteriaRequested = output<void>();

  /** What the professor typed; every open starts clean. */
  readonly quality = linkedSignal<boolean, string>({ source: this.open, computation: () => '' });
  readonly reason = linkedSignal<boolean, string>({ source: this.open, computation: () => '' });
  readonly waived = linkedSignal<boolean, boolean>({
    source: this.open,
    computation: () => this.waivedBefore(),
  });
  readonly touched = linkedSignal<boolean, boolean>({
    source: this.open,
    computation: () => false,
  });
  readonly confirming = signal<Confirming>(null);

  readonly aiText = computed(() => {
    const grade = this.aiGrade();
    return grade === null ? '—' : this.regional.number(grade, '1.0-2');
  });
  /** The sentence around the grade of the automatic correction, which is shown in bold. */
  readonly intro = computed(() => {
    this.i18n.lang();
    const [before = '', after = ''] = this.i18n
      .t(`${KEY}.modal.intro`, { grade: GRADE_MARK })
      .split(GRADE_MARK);
    return { before, after };
  });
  readonly minimumsFailed = computed(() => this.requiredMinimumsMet() === false);

  private readonly draft = computed(() =>
    readGradeDraft(this.quality(), this.reason(), this.waived() && this.minimumsFailed()),
  );
  readonly qualityError = computed(() => {
    if (!this.touched() && this.quality().trim() === '') return '';
    const problem =
      this.draft().qualityProblem ?? (this.quality().trim() === '' ? 'required' : null);
    return problem === null ? '' : this.i18n.t(`${GRADE_KEY}.errors.quality.${problem}`);
  });
  readonly reasonError = computed(() => {
    if (this.draft().reasonProblem !== null) {
      return this.i18n.t(`${GRADE_KEY}.errors.reason.tooLong`);
    }
    return this.touched() && this.reason().trim() === ''
      ? this.i18n.t(`${KEY}.reasonRequired`)
      : '';
  });
  /** The grade is valid and the reason, which this dialog demands, is written. */
  readonly canSave = computed(
    () => this.draft().change !== null && this.reason().trim() !== '' && !this.busy(),
  );

  constructor() {
    // Moves the focus to the new grade once the dialog is on screen.
    afterRenderEffect(() => {
      if (!this.open()) return;
      this.host.nativeElement.querySelector<HTMLInputElement>('input')?.focus();
    });
  }

  /** Saves, after asking for the confirmations the grade needs (waiver, then failing grade). */
  confirmSave(): void {
    this.touched.set(true);
    const change = this.draft().change;
    if (!change || !this.canSave()) return;
    if (change.minimumsWaived) {
      this.confirming.set('waiver');
      return;
    }
    if (this.belowThreshold(change)) {
      this.confirming.set('belowThreshold');
      return;
    }
    this.save.emit(change);
  }

  /** A confirmation was accepted: the waiver one can still be followed by the failing-grade one. */
  onConfirmed(): void {
    const kind = this.confirming();
    const change = this.draft().change;
    this.confirming.set(null);
    if (!change) return;
    if (kind === 'waiver' && this.belowThreshold(change)) {
      this.confirming.set('belowThreshold');
      return;
    }
    this.save.emit(change);
  }

  onConfirmCancelled(): void {
    this.confirming.set(null);
  }

  close(): void {
    if (this.busy()) return;
    this.confirming.set(null);
    this.cancelled.emit();
  }

  private belowThreshold(change: GradeChange): boolean {
    const threshold = this.passingThreshold();
    return threshold !== null && change.quality < threshold;
  }
}
