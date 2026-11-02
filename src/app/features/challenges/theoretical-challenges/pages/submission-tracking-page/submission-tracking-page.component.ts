import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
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
import { MiniProfileService, sameIds } from '../../../../../core/services/mini-profile.service';
import { TokenStoreService } from '../../../../../core/services/token-store.service';

import { ChallengesService } from '../../../data-access/challenges.service';
import { TrackingRow, isDelivered } from '../../../data-access/submission-tracking.models';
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
  private readonly tokenStore = inject(TokenStoreService);
  private readonly studentNames = inject(MiniProfileService);

  /**
   * The roster only names the students it matches by legajo, and attempts are tied to the account,
   * so the rows without a name are named by their account in one batch read.
   */
  private readonly accountNames = rxResource({
    params: computed(
      () => {
        const ids = [
          ...new Set(
            this.rows()
              .filter(row => !row.name)
              .map(row => row.studentId),
          ),
        ].sort();
        return ids.length ? ids : undefined;
      },
      { equal: sameIds },
    ),
    stream: ({ params }) => this.studentNames.names(params),
  });

  /** The roster name, else the name of the account; null while neither is known. */
  private nameOf(row: TrackingRow): string | null {
    return row.name ?? this.accountNames.value()?.get(row.studentId) ?? null;
  }

  override studentLabel(row: TrackingRow): string {
    return this.nameOf(row) ?? super.studentLabel(row);
  }

  readonly challengeId = computed(() => this.context()?.challengeId);
  private readonly contentResources = injectTheoreticalContentResources(
    this.challenges,
    this.challengeId,
  );
  readonly hasQuiz = this.contentResources.hasQuiz;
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

  /** Only a delivered attempt has a view to open: the others answer 404. */
  protected readonly isDelivered = isDelivered;

  /**
   * The theoretical delivery of an attempt (10.2): offered to whoever the screen it opens lets in
   * (the PROFESSOR role of the session, the same check as its route). The cohort role is not read:
   * the cohort does not always carry it, and the back still decides what each role may change.
   */
  override readonly showsTeacherReview = computed(
    () =>
      this.snapshot()?.challenge.type === 'THEORETICAL' &&
      this.tokenStore.hasAnyRole(['PROFESSOR']),
  );

  /**
   * Opens the professor view of one delivered attempt, keeping the course it was opened from. The
   * challenge and the student travel in the URL so the view can list the student's other attempts.
   * The student's name travels in the navigation state, so the view does not look the student up.
   */
  openTeacherReview(attemptId: string, row: TrackingRow): void {
    const context = this.context();
    void this.rectificationRouter.navigate(
      ['/challenges/theoretical/teacher/attempts', attemptId],
      {
        queryParams: {
          cohortId: context?.cohortId,
          challengeId: context?.challengeId,
          studentId: row.studentId,
          from: 'tracking',
        },
        state: { studentName: this.nameOf(row) },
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
