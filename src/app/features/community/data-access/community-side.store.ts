import { HttpResourceRef } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';

import { I18nPort } from '../../../core/i18n';
import { CommunityService } from './community.service';
import { CommunityStore } from './community.store';
import { FeedPage, FeedTab } from './feed.models';
import { relativeTime } from './feed-view';

/** A post of the side column: a link to its thread with a second line (forum · how long ago). */
export interface SidePost {
  id: string;
  title: string;
  meta: string;
}

/** Popular tags the side column shows. */
const MAX_TAGS = 10;

/** Posts each activity block shows. */
const PREVIEW_SIZE = 3;

/**
 * Community-wide blocks of the side column: popular tags, unanswered posts and featured posts.
 * Each one comes from its own resource keyed by the cohort; a failure only empties its block, the
 * feed never waits for them. They are not reloaded after a publish, a vote or a feature: they are a
 * starting point, not a live view. Provided by the community page.
 */
@Injectable()
export class CommunitySideStore {
  private readonly community = inject(CommunityStore);
  private readonly service = inject(CommunityService);
  private readonly i18n = inject(I18nPort);

  private readonly cohortId = (): string | undefined =>
    this.community.currentCohortId() ?? undefined;

  private readonly tagsResource = this.service.popularTags(this.cohortId);
  private readonly unansweredResource = this.service.postsPreview(() => this.preview('unanswered'));
  private readonly featuredResource = this.service.postsPreview(() => this.preview('featured'));

  readonly tags = computed(() =>
    (valueOf(this.tagsResource) ?? []).slice(0, MAX_TAGS).map(tag => tag.name),
  );

  readonly unanswered = computed(() => this.toSidePosts(valueOf(this.unansweredResource)));

  readonly featured = computed(() => this.toSidePosts(valueOf(this.featuredResource)));

  private preview(tab: FeedTab): { cohortId: string; tab: FeedTab; size: number } | undefined {
    const cohortId = this.cohortId();
    return cohortId ? { cohortId, tab, size: PREVIEW_SIZE } : undefined;
  }

  private toSidePosts(page: FeedPage | undefined): SidePost[] {
    const now = new Date();
    const locale = this.i18n.locale();
    const forums = new Map(this.community.forums().map(forum => [forum.id, forum.title]));
    return (page?.items ?? []).map(post => ({
      id: post.id,
      title: post.title,
      meta: [forums.get(post.forumId), relativeTime(post.createdAt, now, locale)]
        .filter(Boolean)
        .join(' · '),
    }));
  }
}

/** A resource in error throws on `value()`, so it is read only when it has one. */
function valueOf<T>(resource: HttpResourceRef<T | undefined>): T | undefined {
  return resource.hasValue() ? resource.value() : undefined;
}
