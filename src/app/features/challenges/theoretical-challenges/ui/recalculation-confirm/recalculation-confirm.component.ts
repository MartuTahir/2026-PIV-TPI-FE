import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { GenericButton, GenericCallout, GenericModal, GenericTextarea } from '@2026-p4-fe/ui';

import { AffectedContent, ImpactSummary } from '../../data-access/theory-bank.models';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';

/** HU48: the longest reason the backend accepts. */
export const MAX_REASON_LENGTH = 500;

/**
 * HU51 (CI-66, CI-72): asks the professor to confirm an edit that recalculates grades, saying how many
 * submissions it touches, that some grades may go down, and which contents (with their course and
 * submission count, never students) are affected. Presentational: the page fetches the impact and saves.
 *
 * Built on `GenericConfirmModal`: an `alertdialog` that reads the warning when it opens, starts on
 * Cancel (`destructive`, so Enter does not confirm by accident), and only closes through its buttons or
 * Esc. The warning is a `GenericCallout` with icon and text, so it does not depend on color.
 */
@Component({
  selector: 'app-recalculation-confirm',
  imports: [
    GenericButton,
    GenericCallout,
    GenericModal,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './recalculation-confirm.component.html',
  styleUrl: './recalculation-confirm.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecalculationConfirmComponent {
  private readonly i18n = inject(I18nPort);

  /** Two-way open state of the dialog. */
  readonly open = model(false);
  /** The impact to confirm, already added up when several edits are saved together. */
  readonly impact = input.required<ImpactSummary>();
  /** HU48: why the question changed; optional, sent with the recalculation. */
  readonly reason = model('');
  /**
   * Readable names of the courses, by Cursos cohort id. A content whose course has no name here is
   * shown as an unidentified course: the screen never shows the cohort id (UUID-008).
   */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());
  /**
   * The confirmed save is running: the dialog stays open with its buttons off and cannot be
   * dismissed. The page closes it once the save answers.
   */
  readonly busy = input(false);

  /** The professor confirmed: save the edit with the confirmation. */
  readonly confirmed = output<void>();
  /** The professor cancelled with the button or Esc: nothing is saved. */
  readonly cancelled = output<void>();

  readonly maxReasonLength = MAX_REASON_LENGTH;

  /** "Cancelar": the dialog closes and nothing is saved. */
  cancel(): void {
    this.open.set(false);
    this.cancelled.emit();
  }

  /** Several questions recalculate at once (a composition): counts are per question, not distinct. */
  readonly perQuestion = computed(() => this.impact().questions.length > 1);

  /**
   * The composition names its questions: the professor sees which edit recalculates, also when only one
   * of several does. The question editor edits a single question and passes no label.
   */
  readonly showQuestions = computed(() => this.impact().questions.some(question => question.label));

  /** The main warning, with the count in words, as CI-66 asks for. */
  readonly warning = computed(() => {
    this.i18n.lang();
    const impact = this.impact();
    return this.perQuestion()
      ? this.i18n.t('theoryBankUi.impact.warningMany', { questions: impact.questions.length })
      : this.count('warning', impact.submissions);
  });

  /**
   * A count in words, with its singular when it is one ("1 entrega", not "1 entregas"), like `flagCountOne`.
   * @param key the plural key under `theoryBankUi.impact`, which has a `*One` sibling
   * @param count the amount
   * @returns the translated text
   */
  count(key: 'warning' | 'requeued' | 'submissions' | 'recalculations', count: number): string {
    this.i18n.lang();
    return this.i18n.t(`theoryBankUi.impact.${key}${count === 1 ? 'One' : ''}`, { count });
  }

  /**
   * How a content is named in the list: its position and the name of its course, or that the course
   * is not identified. Only the course is shown, never students (security of the HU), and never the
   * cohort id, not even shortened.
   * @param content the affected content
   * @param index its position in the list
   * @returns the label
   */
  contentLabel(content: AffectedContent, index: number): string {
    this.i18n.lang();
    const course = content.courseCohortId
      ? this.courseNames().get(content.courseCohortId)?.trim()
      : undefined;
    return course
      ? this.i18n.t('theoryBankUi.impact.content', { number: index + 1, course })
      : this.i18n.t('theoryBankUi.impact.contentWithoutCourse', { number: index + 1 });
  }
}
