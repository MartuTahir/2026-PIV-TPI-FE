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
  readonly readOnlyOverride = signal<boolean>(false);

  /** True when either the community itself, the user's view, or a 409 conflict indicates archived / read-only. */
  readonly isReadOnly = computed(
    () =>
      this.community()?.status === 'READ_ONLY' ||
      this.me()?.isReadOnly === true ||
      this.readOnlyOverride(),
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

  /** Currently selected forum entity. Falls back to first active forum if selected is invalid or archived. */
  readonly selectedForum = computed(() => {
    const active = this.activeForums();
    const selectedId = this.selectedForumId();
    if (selectedId) {
      const match = active.find(f => f.id === selectedId);
      if (match) return match;
    }
    return active[0] ?? null;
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
  }

  setSelectedForumId(forumId: string | null): void {
    this.selectedForumId.set(forumId);
  }

  markReadOnly(): void {
    this.readOnlyOverride.set(true);
  }

  /**
   * Applies loaded cohort data (me, community info, forums) and resolves the active forum selection.
   */
  applyCohortData(
    data: { me: CohortMe; community: CohortCommunity; forums: Forum[] },
    preferredForumId?: string | null,
  ): void {
    this.me.set(data.me);
    this.community.set(data.community);
    this.forums.set(data.forums);

    const active = this.activeForums();
    const candidate = preferredForumId ?? this.selectedForumId();
    const matched = candidate ? active.find(f => f.id === candidate) : null;
    this.selectedForumId.set(matched ? matched.id : (active[0]?.id ?? null));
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
    this.readOnlyOverride.set(false);
  }
}
