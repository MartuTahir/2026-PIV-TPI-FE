import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  model,
  output,
  signal,
  viewChild,
  inject,
} from '@angular/core';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericPagination,
  GenericSearchField,
  GenericSkeleton,
  GenericTabs,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { FEED_PAGE_SIZES, FeedTab } from '../../data-access/feed.models';
import { FeedCard, FeedQuery } from '../../data-access/feed-view';
import { CommunityPostCardComponent } from '../community-post-card/community-post-card.component';

/** Shared by the tabs and the panel this component renders, so `aria-controls` points at it. */
const TABS_ID_PREFIX = 'community-feed';

/** Cards shown while the first page loads. */
const SKELETON_CARDS = [0, 1, 2];

/**
 * The feed of a forum: tabs (Populares, Recientes, Sin respuesta, Destacadas, Resoluciones),
 * search, the cards/list toggle, the posts and the pagination. Presentational: the filters arrive
 * as a {@link FeedQuery} and every change goes out as an output, so the URL stays the only state.
 * Cards is the default view (list-views skill: content to browse).
 */
@Component({
  selector: 'app-community-feed',
  imports: [
    CommunityPostCardComponent,
    ErrorStateComponent,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericPagination,
    GenericSearchField,
    GenericSkeleton,
    GenericTabs,
    GenericViewToggle,
    TPipe,
  ],
  templateUrl: './community-feed.component.html',
  styleUrl: './community-feed.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityFeedComponent {
  readonly cohortId = input.required<string>();
  readonly query = input.required<FeedQuery>();
  readonly cards = input.required<FeedCard[]>();
  /** Every post that matches the filters, not only this page. */
  readonly total = input.required<number>();
  readonly isLoading = input(false);
  readonly hasError = input(false);
  readonly viewMode = input<ViewMode>('cards');
  /** Whether the person may ask in this forum (permission and not read only). */
  readonly canAskQuestion = input(false);
  /** Color of the cohort for the card outlines, or null for the neutral border. */
  readonly accentColor = input<string | null>(null);
  /** Number of resolutions for this challenge/filter that are locked for this viewer (D18). */
  readonly lockedCount = input(0);
  /** Estimated release ISO timestamp for locked resolutions of a single challenge. */
  readonly unlocksAt = input<string | null>(null);
  readonly forumTitle = input<string | null>(null);
  readonly canManage = input(false);

  /** What the search field shows; the container searches after a pause. */
  readonly searchText = model('');

  readonly tabChange = output<FeedTab>();
  readonly tagSelected = output<string>();
  readonly tagCleared = output<void>();
  readonly clearSearch = output<void>();
  readonly searchAllForums = output<void>();
  readonly clearFilters = output<void>();
  readonly viewModeChange = output<ViewMode>();
  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();
  readonly retry = output<void>();
  readonly askQuestion = output<void>();
  readonly publishResolution = output<void>();

  protected readonly tabsIdPrefix = TABS_ID_PREFIX;
  protected readonly pageSizes = [...FEED_PAGE_SIZES];
  protected readonly skeletons = SKELETON_CARDS;

  private readonly i18n = inject(I18nPort);

  protected readonly isResolutionsTab = computed(() => this.query().tab === 'resolutions');

  protected readonly hasLockedResolutions = computed(
    () => this.isResolutionsTab() && this.lockedCount() > 0,
  );

  protected readonly formattedUnlocksAt = computed(() => {
    const raw = this.unlocksAt();
    if (!raw) return null;
    try {
      const date = new Date(raw);
      if (isNaN(date.getTime())) return null;
      return new Intl.DateTimeFormat(this.i18n.locale(), {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
    } catch {
      return null;
    }
  });

  protected readonly isFiltered = computed(() => !!this.query().q || !!this.query().tag);
  protected readonly activeFilterCount = computed(() => {
    let count = 0;
    if (this.query().q) count++;
    if (this.query().tag) count++;
    if (this.forumTitle()) count++;
    return count;
  });

  protected readonly filteredEmptyTitle = computed(() => {
    const q = this.query().q;
    const tag = this.query().tag;
    const forum = this.forumTitle();
    if (q && tag && forum) {
      return this.i18n.t('community.feed.filteredOut.searchInForumWithTagTitle', {
        forum,
        tag,
        query: q,
      });
    }
    if (q && forum) {
      return this.i18n.t('community.feed.filteredOut.searchInForumTitle', { forum, query: q });
    }
    if (q) {
      return this.i18n.t('community.feed.filteredOut.searchAllTitle', { query: q });
    }
    if (tag && forum) {
      return this.i18n.t('community.feed.filteredOut.tagTitle', { forum, tag });
    }
    return this.i18n.t('community.feed.filteredOut.title');
  });

  protected readonly filteredEmptyDescription = computed(() => {
    if (this.query().q) {
      return this.i18n.t('community.feed.filteredOut.descriptionSearch');
    }
    return this.i18n.t('community.feed.filteredOut.description');
  });

  protected readonly tabEmptyTitle = computed(() => {
    const tab = this.query().tab;
    switch (tab) {
      case 'recent':
        return this.i18n.t('community.feed.emptyRecent.title');
      case 'popular':
        return this.i18n.t('community.feed.emptyPopular.title');
      case 'unanswered':
        return this.i18n.t('community.feed.emptyUnanswered.title');
      case 'featured':
        return this.i18n.t('community.feed.emptyFeatured.title');
      case 'resolutions':
        return this.i18n.t('community.feed.emptyResolutions.title');
      default:
        return this.i18n.t('community.feed.empty.title');
    }
  });

  protected readonly tabEmptyDescription = computed(() => {
    const tab = this.query().tab;
    switch (tab) {
      case 'recent':
        return this.i18n.t('community.feed.emptyRecent.description');
      case 'popular':
        return this.i18n.t('community.feed.emptyPopular.description');
      case 'unanswered':
        return this.i18n.t('community.feed.emptyUnanswered.description');
      case 'featured':
        return this.canManage()
          ? this.i18n.t('community.feed.emptyFeatured.descriptionTeacher')
          : this.i18n.t('community.feed.emptyFeatured.description');
      case 'resolutions':
        return this.i18n.t('community.feed.emptyResolutions.description');
      default:
        return this.i18n.t('community.feed.empty.description');
    }
  });

  protected readonly canShowEmptyAction = computed(() => {
    const tab = this.query().tab;
    if (tab === 'resolutions') return this.canAskQuestion();
    if (tab === 'recent' || tab === 'popular') return this.canAskQuestion();
    return false;
  });

  protected readonly hasPosts = computed(() => this.cards().length > 0);

  /** Range shown, for the live summary ("Mostrando 13–24 de 57 preguntas"). */
  protected readonly range = computed(() => {
    const { page, size } = this.query();
    const total = this.total();
    const offset = page * size;
    const visible = Math.min(this.cards().length, Math.max(0, total - offset));
    return {
      from: visible === 0 ? 0 : offset + 1,
      to: visible === 0 ? 0 : offset + visible,
      total,
    };
  });

  private readonly results = viewChild<ElementRef<HTMLElement>>('results');

  /**
   * Set by a page change to the posts that are on screen at that moment. Once a different set is in
   * and nothing is loading, focus moves to the top of the results. Waiting only for "not loading"
   * is not enough: right after the click the container has not yet started the request, so that
   * would focus with the old page still there.
   */
  private readonly postsBeforePageChange = signal<readonly FeedCard[] | null>(null);

  constructor() {
    effect(() => {
      const before = this.postsBeforePageChange();
      if (before === null || this.isLoading() || this.cards() === before) return;
      this.postsBeforePageChange.set(null);
      this.results()?.nativeElement.focus({ preventScroll: false });
    });
  }

  protected onTabChange(id: string): void {
    this.tabChange.emit(id as FeedTab);
  }

  protected onPageChange(page: number): void {
    this.postsBeforePageChange.set(this.cards());
    this.pageChange.emit(page);
  }
}
