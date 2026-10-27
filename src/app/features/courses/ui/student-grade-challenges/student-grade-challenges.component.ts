import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import { GenericBadge, GenericButton, GenericDrawer, GenericEmptyState } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';

import { GRADE_SCALE_MAX } from '../../data-access/cohort-grades.models';
import { formatGradeScore } from '../../data-access/cohort-grades.view';

import {
  GradeChallengeProgress,
  isChallengeNotDelivered,
  splitGradeChallenges,
} from '../../data-access/student-progress.view';

type ChallengeList = 'graded' | 'ungraded';

/**
 * The challenges of the course grade, behind two buttons: the ones already graded and the ones that
 * are not. The card of the grade keeps its size however many challenges the course has, and the
 * detail opens in a drawer. Used by the student's own screen and by the one staff read.
 */
@Component({
  selector: 'app-student-grade-challenges',
  imports: [
    GenericBadge,
    GenericButton,
    GenericDrawer,
    GenericEmptyState,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './student-grade-challenges.component.html',
  styleUrl: './student-grade-challenges.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentGradeChallengesComponent {
  private readonly i18n = inject(I18nPort);

  /** Challenges of the grade, in the order Motor sent them. */
  readonly challenges = input.required<readonly GradeChallengeProgress[]>();

  /** Which list the drawer shows; it stays set while the drawer closes so it does not flash empty. */
  protected readonly selected = signal<ChallengeList>('graded');
  protected readonly isOpen = signal<boolean>(false);

  private readonly groups = computed(() => splitGradeChallenges(this.challenges()));
  protected readonly graded = computed(() => this.groups().graded);
  protected readonly ungraded = computed(() => this.groups().ungraded);
  protected readonly shown = computed(() =>
    this.selected() === 'graded' ? this.graded() : this.ungraded(),
  );

  protected open(list: ChallengeList): void {
    this.selected.set(list);
    this.isOpen.set(true);
  }

  protected close(): void {
    this.isOpen.set(false);
  }

  /** The counted score as the gradebook shows it ("72,5 / 100"), or a dash without one. */
  protected scoreLabel(score: number | null): string {
    const formatted = formatGradeScore(score, this.i18n.locale());
    return formatted === null
      ? '—'
      : this.i18n.t('courses.grades.breakdown.scoreOutOf', {
          score: formatted,
          max: GRADE_SCALE_MAX,
        });
  }

  protected notDelivered(challenge: GradeChallengeProgress): boolean {
    return isChallengeNotDelivered(challenge);
  }
}
