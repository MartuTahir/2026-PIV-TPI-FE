import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericIcon,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { CommunityService } from '../../data-access/community.service';
import { CommunityStore } from '../../data-access/community.store';
import { COMMUNITY_HELP_TOPICS } from '../../help-topics';
import { CommunityForumSelectorComponent } from '../../ui/community-forum-selector/community-forum-selector.component';

/**
 * Main container page for a cohort community, displaying navigation, community heading,
 * forum selector, and the base content layout.
 */
@Component({
  selector: 'app-community-page',
  standalone: true,
  imports: [
    GenericTitle,
    GenericCard,
    GenericSkeleton,
    GenericEmptyState,
    GenericCallout,
    GenericButtonStyle,
    GenericIcon,
    HelpHintComponent,
    CommunityForumSelectorComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './community-page.component.html',
  styleUrl: './community-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityPageComponent {
  readonly store = inject(CommunityStore);
  private readonly communityService = inject(CommunityService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly helpTopic = COMMUNITY_HELP_TOPICS.community;

  readonly cohortId = computed(
    () =>
      this.store.currentCohortId() ??
      this.route.parent?.snapshot.paramMap.get('cohortId') ??
      this.route.snapshot.paramMap.get('cohortId') ??
      '',
  );
  readonly community = this.store.community;
  readonly me = this.store.me;
  readonly activeForums = this.store.activeForums;
  readonly selectedForumId = this.store.selectedForumId;
  readonly selectedForum = this.store.selectedForum;
  readonly isReadOnly = this.store.isReadOnly;
  readonly canCreatePosts = this.store.canCreatePosts;
  readonly isLoading = this.store.isLoading;
  readonly error = this.store.error;

  onForumSelected(forumId: string): void {
    this.store.setSelectedForumId(forumId);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { foro: forumId },
      queryParamsHandling: 'merge',
    });
  }

  retry(): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;

    this.store.setLoading(true);
    this.store.setError(null);

    this.communityService.loadCohortData(cohortId).subscribe({
      next: ({ me, community, forums }) => {
        this.store.setMe(me);
        this.store.setCommunity(community);
        this.store.setForums(forums);

        const active = forums
          .filter(f => !f.isArchived)
          .sort((a, b) => a.displayOrder - b.displayOrder);
        const currentSelected = this.store.selectedForumId();
        const matched = currentSelected ? active.find(f => f.id === currentSelected) : null;
        this.store.setSelectedForumId(matched ? matched.id : (active[0]?.id ?? null));

        this.store.setLoading(false);
      },
      error: (err: unknown) => {
        this.store.setLoading(false);
        if (err instanceof HttpErrorResponse && err.status === 403) {
          void this.router.navigate(['/courses', cohortId, 'community', 'access-denied']);
        } else {
          this.store.setError('community.errorState');
        }
      },
    });
  }
}
