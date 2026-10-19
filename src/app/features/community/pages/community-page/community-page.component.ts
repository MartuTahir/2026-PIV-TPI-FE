import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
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
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly helpTopic = COMMUNITY_HELP_TOPICS.community;

  readonly cohortId = computed(() => this.store.currentCohortId() ?? '');
  readonly community = this.store.community;
  readonly me = this.store.me;
  readonly forums = this.store.forums;
  readonly selectedForumId = this.store.selectedForumId;
  readonly selectedForum = this.store.selectedForum;
  readonly isReadOnly = this.store.isReadOnly;
  readonly canCreateForums = this.store.canCreateForums;
  readonly canCreatePosts = this.store.canCreatePosts;
  readonly isLoading = this.store.isLoading;

  onForumSelected(forumId: string): void {
    this.store.setSelectedForumId(forumId);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { foro: forumId },
      queryParamsHandling: 'merge',
    });
  }

  onCreateForum(): void {
    // Will trigger creation drawer in HU-C2.1
  }

  onAskQuestion(): void {
    // Will navigate to question editor in HU-C2.2
  }
}
