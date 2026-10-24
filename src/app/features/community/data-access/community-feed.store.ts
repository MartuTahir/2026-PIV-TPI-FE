import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { debounceTime, map } from 'rxjs';

import { ViewMode } from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { I18nPort } from '../../../core/i18n';
import { CommunityStore } from './community.store';
import { FeedPage, FeedTab } from './feed.models';
import { FeedQuery, parseFeedQuery, toFeedCard, toFeedQueryParams } from './feed-view';

/** `localStorage` key of the cards/list preference of the feed (list-views skill). */
export const FEED_VIEW_KEY = 'tpi.view.community.feed';

/** Cards is the default: the feed is content to browse (list-views skill). */
const DEFAULT_VIEW_MODE: ViewMode = 'cards';

/** Wait after the last keystroke before searching (HU-C2.3-T3). */
const SEARCH_DEBOUNCE_MS = 300;

/**
 * State of the cohort feed: the filters live in the URL (tab, search, tag, page and size), so a
 * shared link or a page reload opens the same feed, and the posts come from one `httpResource`
 * that follows them. Provided by the page that shows the feed, so it lives as long as that page.
 */
@Injectable()
export class CommunityFeedStore {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);
  private readonly community = inject(CommunityStore);

  /** Filters as the URL has them. */
  readonly query = toSignal(this.route.queryParamMap.pipe(map(parseFeedQuery)), {
    initialValue: parseFeedQuery(this.route.snapshot.queryParamMap),
  });

  /** What the search field shows: follows the URL, and a keystroke searches after a pause. */
  readonly searchText = linkedSignal(() => this.query().q);

  readonly viewMode = signal<ViewMode>(readViewMode());

  readonly feed = this.http.resource<FeedPage>(() => {
    const cohortId = this.community.currentCohortId();
    const forumId = this.community.selectedForum()?.id;
    if (!cohortId || !forumId) return undefined;
    const query = this.query();
    // The case converter only maps bodies: these names go as the backend expects them.
    const params: Record<string, string | number> = {
      forum_id: forumId,
      page: query.page,
      size: query.size,
    };
    if (query.q) {
      params['q'] = query.q;
    } else {
      params['tab'] = query.tab;
    }
    if (query.tag) params['tag'] = query.tag;
    return { url: `/community/cohorts/${cohortId}/posts`, params };
  });

  /** The last page answered. A resource in error throws on `value()`, so it is read only when it has one. */
  private readonly lastPage = computed(() =>
    this.feed.hasValue() ? this.feed.value() : undefined,
  );

  readonly cards = computed(() => {
    const now = new Date();
    const locale = this.i18n.locale();
    return (this.lastPage()?.items ?? []).map(post => toFeedCard(post, now, locale));
  });

  readonly total = computed(() => this.lastPage()?.total ?? 0);

  /** Number of resolutions matching filters not visible yet to the viewer (D18, HU-C7.2). */
  readonly lockedCount = computed(() => this.lastPage()?.lockedCount ?? 0);

  /** Estimated release ISO timestamp for locked resolutions of a single challenge, or null. */
  readonly unlocksAt = computed(() => this.lastPage()?.unlocksAt ?? null);

  constructor() {
    toObservable(this.searchText)
      .pipe(debounceTime(SEARCH_DEBOUNCE_MS), takeUntilDestroyed())
      .subscribe(text => {
        const q = text.trim();
        // Typing back to what the URL already says is not a new search.
        if (q !== this.query().q) this.update({ q, page: 0 }, true);
      });
  }

  setTab(tab: FeedTab): void {
    this.update({ tab, page: 0 });
  }

  setPage(page: number): void {
    this.update({ page });
  }

  setPageSize(size: number): void {
    this.update({ size, page: 0 });
  }

  setTag(tag: string): void {
    this.update({ tag, page: 0 });
  }

  clearSearch(): void {
    this.searchText.set('');
    this.update({ q: '', page: 0 });
  }

  clearTag(): void {
    this.update({ tag: '', page: 0 });
  }

  /** Drops the search and the tag; the tab stays, since it is a view, not a filter the person typed. */
  clearFilters(): void {
    this.searchText.set('');
    this.update({ q: '', tag: '', page: 0 });
  }

  setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    try {
      localStorage.setItem(FEED_VIEW_KEY, mode);
    } catch {
      // Remembering the layout is optional: blocked storage only means it is not remembered.
    }
  }

  reload(): void {
    this.feed.reload();
  }

  /**
   * Moves the filters forward in the URL; the request follows from there.
   * @param changes the filters that change
   * @param replaceUrl true for typing, so each search does not add a history entry
   */
  private update(changes: Partial<FeedQuery>, replaceUrl = false): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toFeedQueryParams({ ...this.query(), ...changes }),
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }
}

function readViewMode(): ViewMode {
  try {
    const stored = localStorage.getItem(FEED_VIEW_KEY);
    return stored === 'cards' || stored === 'list' ? stored : DEFAULT_VIEW_MODE;
  } catch {
    return DEFAULT_VIEW_MODE;
  }
}
