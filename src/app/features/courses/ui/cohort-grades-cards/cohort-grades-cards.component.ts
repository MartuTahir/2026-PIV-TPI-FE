import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButtonStyle, GenericCard, GenericIcon, Tone } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  CourseGradeBreakdown,
  CourseGradeStatus,
  GradebookColumn,
  GradebookRow,
} from '../../data-access/cohort-grades.models';
import { formatGradeScore } from '../../data-access/cohort-grades.view';
import {
  BreakdownLoadState,
  CohortGradeBreakdownComponent,
} from '../cohort-grade-breakdown/cohort-grade-breakdown.component';

const STATUS_TONE: Record<CourseGradeStatus, Tone> = {
  APPROVED: 'success',
  FAILED: 'danger',
  IN_PROGRESS: 'primary',
  NOT_STARTED: 'neutral',
};

/**
 * Card view of the gradebook: one card per student with the final grade and its progress.
 * A student's breakdown opens inside their card, which then takes the whole row.
 */
@Component({
  selector: 'app-cohort-grades-cards',
  standalone: true,
  imports: [
    CohortGradeBreakdownComponent,
    GenericBadge,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    TPipe,
  ],
  templateUrl: './cohort-grades-cards.component.html',
  styleUrl: './cohort-grades-cards.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGradesCardsComponent {
  private readonly i18n = inject(I18nPort);

  /** Rows of the current page. */
  readonly rows = input.required<GradebookRow[]>();
  /** Number of graded challenges, the total each student progresses against. */
  readonly challengeCount = input.required<number>();

  /** Challenge columns, in roadmap order, to sort the breakdown like the grid. */
  readonly columns = input<GradebookColumn[]>([]);
  /** Student whose breakdown is open inside their card, or null. */
  readonly selectedStudentId = input<string | null>(null);
  readonly breakdownState = input<BreakdownLoadState>('loading');
  readonly breakdown = input<CourseGradeBreakdown | null>(null);
  readonly cohortId = input<string>();
  readonly expandedChallengeId = input<string | null>(null);

  /** The open breakdown changed: a student id, or null when it was closed. */
  readonly selectionChange = output<string | null>();
  /** The breakdown failed to load and the user asked to try again. */
  readonly retry = output();

  protected readonly cards = computed(() => {
    const locale = this.i18n.locale();
    return this.rows().map(row => ({
      row,
      finalLabel: formatGradeScore(row.finalScore, locale),
      tone: STATUS_TONE[row.status],
      open: row.student.userId === this.selectedStudentId(),
    }));
  });

  /** The button toggles: a second click closes the open breakdown. */
  protected toggle(studentId: string): void {
    this.selectionChange.emit(this.selectedStudentId() === studentId ? null : studentId);
  }
}
