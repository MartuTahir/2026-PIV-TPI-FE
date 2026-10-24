import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  effect,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { Forum } from '../../data-access/community.models';
import { FEED_PAGE_SIZES, FeedTab } from '../../data-access/feed.models';
import { FeedCard, FeedQuery } from '../../data-access/feed-view';
import { CommunityPostCardComponent } from '../community-post-card/community-post-card.component';

/** Shared by the tabs and the panel this component renders, so `aria-controls` points at it. */
const TABS_ID_PREFIX = 'community-feed';

/** Cards shown while the first page loads. */
const SKELETON_CARDS = [0, 1, 2];

/**
 * The feed of a forum: toolbar (forum selector, management actions, search, cards/list toggle),
 * tabs (Populares, Recientes, Sin respuesta, Destacadas, Resoluciones),
 * post list and pagination matching the institutional design.
 */
@Component({
  selector: 'app-community-feed',
  standalone: true,
  imports: [
    CommunityPostCardComponent,
    ErrorStateComponent,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericTabs,
    TPipe,
  ],
  templateUrl: './community-feed.component.html',
  styleUrl: './community-feed.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityFeedComponent {
  private readonly i18n = inject(I18nPort);
  readonly cohortId = input.required<string>();
  readonly query = input.required<FeedQuery>();
  readonly cards = input.required<FeedCard[]>();
  /** Every post that matches the filters, not only this page. */
  readonly total = input.required<number>();
  readonly isLoading = input(false);
  readonly hasError = input(false);
  /** Whether the person may ask in this forum (permission and not read only). */
  readonly canAskQuestion = input(false);
  /** Color of the cohort for the card outlines, or null for the neutral border. */
  readonly accentColor = input<string | null>(null);
  /** Number of resolutions for this challenge/filter that are locked for this viewer (D18). */
  readonly lockedCount = input(0);
  /** Estimated release ISO timestamp for locked resolutions of a single challenge. */
  readonly unlocksAt = input<string | null>(null);

  /** Forums available for selection. */
  readonly forums = input<Forum[]>([]);
  readonly selectedForumId = input<string | null>(null);
  readonly selectedForum = input<Forum | null>(null);
  readonly canManageForums = input(false);
  readonly isReadOnly = input(false);

  /** What the search field shows; the container searches after a pause. */
  readonly searchText = model('');

  readonly tabChange = output<FeedTab>();
  readonly tagSelected = output<string>();
  readonly tagCleared = output<void>();
  readonly clearFilters = output<void>();
  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();
  readonly retry = output<void>();
  readonly askQuestion = output<void>();
  readonly publishResolution = output<void>();
  readonly forumSelected = output<string>();
  readonly createForumRequested = output<void>();
  readonly editForumRequested = output<void>();
  readonly archiveForumRequested = output<void>();
  readonly restoreForumRequested = output<void>();

  protected readonly tabsIdPrefix = TABS_ID_PREFIX;
  protected readonly pageSizes = [...FEED_PAGE_SIZES];
  protected readonly skeletons = SKELETON_CARDS;

  protected readonly forumOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('community.forums.allForums') },
      ...this.forums().map(f => ({ value: f.id, label: f.title })),
    ];
  });

  protected readonly isFiltered = computed(() => !!this.query().q || !!this.query().tag);

  protected readonly hasPosts = computed(() => this.cards().length > 0);

  /** Whether the locked resolutions notice must be presented (resolutions tab only, lockedCount > 0). */
  protected readonly showLockedNotice = computed(
    () => this.query().tab === 'resolutions' && this.lockedCount() > 0,
  );

  /** Formatted release date (or null if absent or malformed). */
  protected readonly formattedUnlockDate = computed(() => {
    const raw = this.unlocksAt();
    if (!raw) return null;
    const parsed = new Date(raw);
    if (isNaN(parsed.getTime())) return null;
    return parsed.toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  });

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
   * and nothing is loading, focus moves to the top of the results.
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
