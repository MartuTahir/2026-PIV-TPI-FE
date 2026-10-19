import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  GenericBadgeShowcase,
  GenericButton,
  GenericEmptyState,
  GenericSkeleton,
  GenericSubtitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { BadgesDataPort } from '../../data-access/badges/badges-data.port';
import { badgeShowcaseItem } from '../../data-access/badges/badge-showcase';

/**
 * «Mis insignias» of a course for the student: the earned ones, saying why each was earned and
 * when, and the pending ones, saying what earns them. Same data as their row of the ranking, in a
 * place of its own reached from the course content.
 */
@Component({
  selector: 'app-student-badges',
  imports: [
    GenericBadgeShowcase,
    GenericButton,
    GenericEmptyState,
    GenericSkeleton,
    GenericSubtitle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './student-badges.component.html',
  styleUrl: './student-badges.component.css',
})
export class StudentBadgesComponent {
  /** Course-cohort whose badges are shown. */
  readonly courseCohortId = input.required<string>();

  private readonly data = inject(BadgesDataPort);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);

  /** The signed-in student's badges of the course (never another student's). */
  protected readonly badges = rxResource({
    params: () => {
      const courseId = this.courseCohortId();
      const studentId = this.auth.currentUser()?.id;
      return courseId && studentId ? { courseId, studentId } : undefined;
    },
    stream: ({ params }) => this.data.getStudentBadges(params.courseId, params.studentId),
  });

  protected readonly earned = computed(() => {
    this.i18n.lang(); // re-translate when the language changes
    return (this.badges.value()?.earned ?? []).map(b => badgeShowcaseItem(this.i18n, b, true));
  });

  protected readonly pending = computed(() => {
    this.i18n.lang();
    return (this.badges.value()?.pending ?? []).map(b => badgeShowcaseItem(this.i18n, b, false));
  });
}
