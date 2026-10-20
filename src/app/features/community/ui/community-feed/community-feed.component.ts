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

  /** Set by a page change: once the new page is in, focus moves to the top of the results. */
  private readonly focusResultsOnLoad = signal(false);

  constructor() {
    effect(() => {
      if (!this.focusResultsOnLoad() || this.isLoading()) return;
      this.cards();
      this.focusResultsOnLoad.set(false);
      this.results()?.nativeElement.focus({ preventScroll: false });
    });
  }

  protected onTabChange(id: string): void {
    this.tabChange.emit(id as FeedTab);
  }

  protected onPageChange(page: number): void {
    this.focusResultsOnLoad.set(true);
    this.pageChange.emit(page);
  }
}
