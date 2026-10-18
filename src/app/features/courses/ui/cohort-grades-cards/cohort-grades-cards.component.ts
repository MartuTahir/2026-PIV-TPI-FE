import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericCard, Tone } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CourseGradeStatus, GradebookRow } from '../../data-access/cohort-grades.models';
import { formatGradeScore } from '../../data-access/cohort-grades.view';

const STATUS_TONE: Record<CourseGradeStatus, Tone> = {
  APPROVED: 'success',
  FAILED: 'danger',
  IN_PROGRESS: 'primary',
  NOT_STARTED: 'neutral',
};

/** Card view of the gradebook: one card per student with the final grade and its progress. */
@Component({
  selector: 'app-cohort-grades-cards',
  standalone: true,
  imports: [GenericBadge, GenericCard, TPipe],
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

  protected readonly cards = computed(() => {
    const locale = this.i18n.locale();
    return this.rows().map(row => ({
      row,
      finalLabel: formatGradeScore(row.finalScore, locale),
      tone: STATUS_TONE[row.status],
    }));
  });
}
