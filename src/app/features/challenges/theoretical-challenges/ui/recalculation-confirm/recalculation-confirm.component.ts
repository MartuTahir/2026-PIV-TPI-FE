import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import {
  GenericCallout,
  GenericConfirmModal,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import {
  AffectedContent,
  EditImpactPreview,
  ImpactSummary,
} from '../../data-access/theory-bank.models';
import { DEFAULT_GRADE_SCALE, GradeScale, formatInScale } from '../../data-access/grade-scale';
import { I18nPort, TPipe } from '../../../../../core/i18n';

/** HU48: the longest reason the backend accepts. */
export const MAX_REASON_LENGTH = 500;

/** How many deliveries the impact table lists; the rest are only counted. */
export const MAX_IMPACT_STUDENT_ROWS = 10;

/** Characters of the delivery id shown in the impact table: enough to tell deliveries apart, never a student. */
const SHORT_DELIVERY_ID_LENGTH = 8;

/** The status of a delivery whose total grade the professor fixed by hand: the recalculation keeps it. */
const MANUAL_TOTAL_STATUS = 'MANUAL_TOTAL';

/** The counts of the impact preview, each with its singular key (`*One`). */
export type ImpactCountKey =
  | 'increased'
  | 'decreased'
  | 'unchanged'
  | 'passedToFailed'
  | 'failedToPassed'
  | 'incompatible'
  | 'manualTotal';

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
  imports: [GenericConfirmModal, GenericCallout, GenericTable, GenericTextarea, TPipe],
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
  /**
   * The deliveries the edit recalculates, from the impact preview of the quiz editor. Absent where the page
   * only has the estimate (the question editor): the dialog then shows the estimate alone.
   */
  readonly studentImpact = input<EditImpactPreview | null>(null);
  /** The scale the quiz's grades show in; the impact preview sends them on 100 (CI-69). */
  readonly gradeScale = input<GradeScale>(DEFAULT_GRADE_SCALE);
  /** i18n key of the confirm button: the quiz editor says it recalculates, the question editor saves. */
  readonly confirmKey = input<string>('theoryBankUi.impact.confirm');
  /** HU48: why the question changed; optional, sent with the recalculation. */
  readonly reason = model('');
  /**
   * Readable names of the courses, by Cursos cohort id. A content whose course has no name here is
   * shown as an unidentified course: the screen never shows the cohort id (UUID-008).
   */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** The professor confirmed: save the edit with the confirmation. */
  readonly confirmed = output<void>();
  /** The professor cancelled with the button or Esc: nothing is saved. */
  readonly cancelled = output<void>();

  readonly maxReasonLength = MAX_REASON_LENGTH;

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

  /** Columns of the deliveries table: the delivery, its grade before the edit and after it. */
  readonly studentColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'delivery', header: this.i18n.t('theoryBankUi.impact.studentsDelivery') },
      {
        key: 'previous',
        header: this.i18n.t('theoryBankUi.impact.studentsPrevious'),
        align: 'right',
      },
      { key: 'next', header: this.i18n.t('theoryBankUi.impact.studentsNext'), align: 'right' },
    ];
  });

  /** The first deliveries of the impact, one row each, named by a shortened delivery id only. */
  readonly studentRows = computed<GenericTableRow[]>(() => {
    const preview = this.studentImpact();
    if (!preview) return [];
    this.i18n.lang();
    const locale = this.i18n.locale();
    const scale = this.gradeScale();
    return preview.students.slice(0, MAX_IMPACT_STUDENT_ROWS).map(student => ({
      id: student.deliveryId,
      delivery: student.deliveryId.slice(0, SHORT_DELIVERY_ID_LENGTH),
      previous: formatInScale(student.previousGrade, scale, locale),
      next:
        student.status === MANUAL_TOTAL_STATUS
          ? this.i18n.t('theoryBankUi.impact.studentsManualTotal')
          : student.newGrade === null
            ? this.i18n.t('theoryBankUi.impact.studentsNoGrade')
            : formatInScale(student.newGrade, scale, locale),
    }));
  });

  /** Deliveries past the table, which are only counted. */
  readonly studentsMore = computed(() => {
    const preview = this.studentImpact();
    return preview ? Math.max(0, preview.students.length - MAX_IMPACT_STUDENT_ROWS) : 0;
  });

  /**
   * A count of the impact preview in words, with its singular when it is one.
   * @param key the key under `theoryBankUi.impact`, which has a `*One` sibling
   * @param count the amount
   * @returns the translated text
   */
  impactCount(key: ImpactCountKey, count: number): string {
    this.i18n.lang();
    return this.i18n.t(`theoryBankUi.impact.${key}${count === 1 ? 'One' : ''}`, { count });
  }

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
