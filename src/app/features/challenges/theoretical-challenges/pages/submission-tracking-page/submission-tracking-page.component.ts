import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericModal,
  GenericSkeleton,
  GenericStat,
  GenericTable,
  GenericTableCell,
  GenericTextarea,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { EvidenceEntryLinkComponent } from '../../../practical-challenges/evidence/ui/evidence-entry-link/evidence-entry-link.component';
import { UserMiniProfileComponent } from '../../../../../shared/ui/user-mini-profile/user-mini-profile.component';
import { PageComponent } from '../../../../../core/layout/page/page.component';

import { ChallengesService } from '../../../data-access/challenges.service';
import { SubmissionTrackingPageComponent } from '../../../pages/submission-tracking-page/submission-tracking-page.component';
import { AppealsCountService } from '../../data-access/appeals-count.service';
import { injectTheoreticalContentResources } from '../../data-access/theoretical-content';

/** Own view: keeps the reads and actions of the shared tracking and adds the theoretical metrics. */
@Component({
  selector: 'app-theoretical-submission-tracking-page',
  imports: [
    PageComponent,
    OverlayFocusDirective,
    TPipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericModal,
    GenericSkeleton,
    GenericStat,
    GenericTable,
    GenericTableCell,
    GenericTextarea,
    GenericTooltip,
    EvidenceEntryLinkComponent,
    UserMiniProfileComponent,
  ],
  templateUrl: './submission-tracking-page.component.html',
  styleUrl: './submission-tracking-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoreticalSubmissionTrackingPageComponent extends SubmissionTrackingPageComponent {
  private readonly rectificationRouter = inject(Router);
  private readonly challenges = inject(ChallengesService);
  private readonly appealsService = inject(AppealsCountService);

  readonly challengeId = computed(() => this.context()?.challengeId);
  private readonly contentResources = injectTheoreticalContentResources(
    this.challenges,
    this.challengeId,
  );
  /** Some version has a quiz: the current one may have none and an older one still has appeals. */
  readonly hasQuiz = computed(() => (this.contentResources.contentIds()?.length ?? 0) > 0);
  // Counted per challenge, so the appeals of every version add up; without a quiz there is none.
  readonly appealsResource = this.appealsService.resource(
    () => (this.hasQuiz() ? this.challengeId() : undefined),
    () => this.context()?.cohortId,
  );

  readonly appealsCount = computed(() => this.appealsResource.value()?.pending);

  readonly isAppealsLoading = computed(
    () =>
      this.appealsResource.isLoading() ||
      this.contentResources.challenge.isLoading() ||
      this.contentResources.versions.isLoading(),
  );

  readonly hasAppealsError = computed(
    () =>
      !!this.appealsResource.error() ||
      !!this.contentResources.challenge.error() ||
      !!this.contentResources.versions.error(),
  );

  readonly appealsValue = computed<string | number>(() => {
    if (this.isAppealsLoading()) return '—';
    if (this.hasAppealsError() || !this.hasQuiz()) return '—';
    return this.appealsCount() ?? '—';
  });

  readonly appealsTone = computed<'gold' | 'neutral'>(() => {
    const count = this.appealsCount();
    return count !== undefined && count > 0 && !this.isAppealsLoading() && !this.hasAppealsError()
      ? 'gold'
      : 'neutral';
  });

  readonly appealsTooltipText = computed(() => {
    if (this.hasAppealsError()) {
      return this.i18n.t('submissionTracking.appealsError');
    }
    if (!this.hasQuiz()) {
      return this.i18n.t('submissionTracking.appealsNoContent');
    }
    return this.i18n.t('submissionTracking.appealsTooltip');
  });

  readonly appealsAriaLabel = computed(() => {
    const label = this.i18n.t('submissionTracking.appealedQuestions');
    const value = this.appealsValue();
    const tip = this.appealsTooltipText();
    return `${label}: ${value}. ${tip}`;
  });

  /** Back to the course it was opened from; without a course in the URL, to the catalog like the shared tracking. */
  readonly courseTree = computed(() => {
    const cohortId = this.context()?.cohortId;
    return cohortId
      ? this.rectificationRouter.createUrlTree(['/courses', cohortId, 'grades'])
      : this.backTree();
  });

  /**
   * The theoretical delivery of an attempt (10.2): only a professor of the cohort sees it, and the
   * screen it opens checks the same role again. The practical evidence link does not apply here.
   */
  readonly showsTeacherReview = computed(
    () =>
      this.canWrite() &&
      this.snapshot()?.cohort.professorRole === 'PROFESSOR' &&
      this.snapshot()?.challenge.type === 'THEORETICAL',
  );

  /**
   * Opens the professor view of one delivered attempt, keeping the course it was opened from. The
   * student's name travels in the navigation state, so the view does not look the student up.
   */
  openTeacherReview(attemptId: string, studentName: string | null): void {
    const cohortId = this.context()?.cohortId;
    void this.rectificationRouter.navigate(
      ['/challenges/theoretical/teacher/attempts', attemptId],
      {
        queryParams: { cohortId },
        state: { studentName },
      },
    );
  }

  /** The integrity alerts of this challenge in this course: the review reads both from its URL. */
  openIntegrity(): void {
    const context = this.context();
    if (context)
      void this.rectificationRouter.navigate(['/challenges/theoretical/integrity'], {
        queryParams: { cohortId: context.cohortId, challengeId: context.challengeId },
      });
  }

  rectify(): void {
    const challengeId = this.context()?.challengeId;
    if (challengeId)
      void this.rectificationRouter.navigate(['/challenges/theoretical', challengeId, 'rectify'], {
        queryParams: { cohortId: this.context()?.cohortId },
      });
  }
}
