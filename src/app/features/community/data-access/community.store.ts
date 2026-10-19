import { Injectable, computed, signal } from '@angular/core';

import { CohortCommunity, CohortMe, Forum } from './community.models';

/**
 * Signal-based store holding the contextual state of the active cohort community.
 */
@Injectable({
  providedIn: 'root',
})
export class CommunityStore {
  readonly currentCohortId = signal<string | null>(null);
  readonly community = signal<CohortCommunity | null>(null);
  readonly me = signal<CohortMe | null>(null);
  readonly forums = signal<Forum[]>([]);
  readonly selectedForumId = signal<string | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  /** True when either the community itself or the user's view indicates archived / read-only. */
  readonly isReadOnly = computed(
    () => this.community()?.status === 'READ_ONLY' || this.me()?.isReadOnly === true,
  );

  /** Whether the user can create official forums in this cohort. */
  readonly canCreateForums = computed(
    () => (this.me()?.permissions.canCreateForums ?? false) && !this.isReadOnly(),
  );

  /** Whether the user can create posts / ask questions in this cohort. */
  readonly canCreatePosts = computed(
    () => (this.me()?.permissions.canCreatePosts ?? false) && !this.isReadOnly(),
  );

  /** Active (non-archived) forums ordered by displayOrder. */
  readonly activeForums = computed(() =>
    this.forums()
      .filter(f => !f.isArchived)
      .sort((a, b) => a.displayOrder - b.displayOrder),
  );

  /** Currently selected forum entity. */
  readonly selectedForum = computed(() => {
    const selectedId = this.selectedForumId();
    if (!selectedId) return this.activeForums()[0] ?? null;
    return this.forums().find(f => f.id === selectedId) ?? null;
  });

  setCohortId(cohortId: string): void {
    this.currentCohortId.set(cohortId);
  }

  setCommunity(community: CohortCommunity): void {
    this.community.set(community);
  }

  setMe(me: CohortMe): void {
    this.me.set(me);
  }

  setForums(forums: Forum[]): void {
    this.forums.set(forums);
    if (!this.selectedForumId() && forums.length > 0) {
      const firstActive = forums.find(f => !f.isArchived);
      if (firstActive) {
        this.selectedForumId.set(firstActive.id);
      }
    }
  }

  setSelectedForumId(forumId: string | null): void {
    this.selectedForumId.set(forumId);
  }

  setLoading(isLoading: boolean): void {
    this.isLoading.set(isLoading);
  }

  setError(error: string | null): void {
    this.error.set(error);
  }

  reset(): void {
    this.currentCohortId.set(null);
    this.community.set(null);
    this.me.set(null);
    this.forums.set([]);
    this.selectedForumId.set(null);
    this.isLoading.set(false);
    this.error.set(null);
  }
}
