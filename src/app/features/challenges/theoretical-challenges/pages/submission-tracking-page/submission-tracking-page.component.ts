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
  GenericTitle,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { EvidenceEntryLinkComponent } from '../../../practical-challenges/evidence/ui/evidence-entry-link/evidence-entry-link.component';
import { UserMiniProfileComponent } from '../../../../../shared/ui/user-mini-profile/user-mini-profile.component';
import { BackLinkComponent } from '../../../../../shared/ui/back-link/back-link.component';

import { ChallengesService } from '../../../data-access/challenges.service';
import { SubmissionTrackingPageComponent } from '../../../pages/submission-tracking-page/submission-tracking-page.component';
import { AppealsCountService } from '../../data-access/appeals-count.service';
import { injectTheoreticalContentResources } from '../../data-access/theoretical-content';

/** Vista propia: conserva las lecturas y acciones del seguimiento compartido y añade métricas teóricas. */
@Component({
  selector: 'app-theoretical-submission-tracking-page',
  imports: [
    BackLinkComponent,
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
    GenericTitle,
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
  readonly contentId = this.contentResources.contentId;
  readonly appealsResource = this.appealsService.resource(this.contentId);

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
    if (this.hasAppealsError() || !this.contentId()) return '—';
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
    if (!this.contentId()) {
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

  /** Vuelve al curso desde el que se abrió; sin curso en la URL, al catálogo como el seguimiento compartido. */
  readonly courseTree = computed(() => {
    const cohortId = this.context()?.cohortId;
    return cohortId
      ? this.rectificationRouter.createUrlTree(['/courses', cohortId, 'grades'])
      : this.backTree();
  });

  rectify(): void {
    const challengeId = this.context()?.challengeId;
    if (challengeId)
      void this.rectificationRouter.navigate(['/challenges/theoretical', challengeId, 'rectify'], {
        queryParams: { cohortId: this.context()?.cohortId },
      });
  }
}
