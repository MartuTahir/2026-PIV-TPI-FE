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
} from '@angular/core';

import {
  GenericButtonStyle,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSkeleton,
  GenericTabs,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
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
    GenericButtonStyle,
    GenericEmptyState,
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

  /** What the search field shows; the container searches after a pause. */
  readonly searchText = model('');

  readonly tabChange = output<FeedTab>();
  readonly tagSelected = output<string>();
  readonly tagCleared = output<void>();
  readonly clearFilters = output<void>();
  readonly viewModeChange = output<ViewMode>();
  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();
  readonly retry = output<void>();
  readonly askQuestion = output<void>();

  protected readonly tabsIdPrefix = TABS_ID_PREFIX;
  protected readonly pageSizes = [...FEED_PAGE_SIZES];
  protected readonly skeletons = SKELETON_CARDS;

  protected readonly isFiltered = computed(() => !!this.query().q || !!this.query().tag);

  protected readonly hasPosts = computed(() => this.cards().length > 0);

  /** Range shown, for the live summary ("Mostrando 13–24 de 57 preguntas"). */
  protected readonly range = computed(() => {
    const { page, size } = this.query();
    const total = this.total();
    return {
      from: total === 0 ? 0 : page * size + 1,
      to: Math.min((page + 1) * size, total),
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
