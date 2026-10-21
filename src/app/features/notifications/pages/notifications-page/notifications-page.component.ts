import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericButton,
  GenericEmptyState,
  GenericPagination,
  GenericSkeleton,
  GenericViewToggle,
  type ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ListFilterBarComponent } from '../../../../shared/ui/list-filter-bar/list-filter-bar.component';
import { UserLookupService } from '../../../admin/data-access/user-lookup.service';
import { isChatUrl } from '../../../chat/data-access/chat-notification-target';
import { joinedPersonName } from '../../../chat/data-access/person-name';
import { ChatPanelStateService } from '../../../chat/data-access/chat-panel-state.service';
import { chatNotificationAuthorId } from '../../data-access/chat-bell-title';
import { readHistoryView, saveHistoryView } from '../../data-access/history-view-preference';
import type { UserNotification } from '../../data-access/models/notification.model';
import { categoryLabel } from '../../data-access/notification-category-label';
import {
  EMPTY_NOTIFICATION_FILTERS,
  activeFilterCount,
  filtersFromQuery,
  filtersToQuery,
  hasActiveFilters,
  type NotificationFilters,
} from '../../data-access/notification-filters';
import { NotificationsService } from '../../data-access/services/notifications.service';
import { NotificationCardComponent } from '../../ui/notification-card/notification-card.component';
import { NotificationFiltersComponent } from '../../ui/notification-filters/notification-filters.component';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/** Items per page; the backend clamps sizes above 50. */
export const HISTORY_PAGE_SIZE = 20;

/**
 * Full notification history for `/notifications`.
 *
 * Filters and page live in the URL, so a link or a reload reopens the same view; the page
 * owns its own feed, so filtering here does not filter the bell. Default view: list, because
 * notices read as a feed (list-views skill); the cards/list choice is remembered per browser.
 */
@Component({
  selector: 'app-notifications-page',
  imports: [
    AnnouncePaginationDirective,
    GenericButton,
    GenericEmptyState,
    GenericPagination,
    GenericSkeleton,
    GenericViewToggle,
    NotificationCardComponent,
    ListFilterBarComponent,
    NotificationFiltersComponent,
    TPipe,
  ],
  templateUrl: './notifications-page.component.html',
  styleUrl: './notifications-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [UserLookupService],
})
export class NotificationsPageComponent {
  readonly service = inject(NotificationsService);
  private readonly names = inject(UserLookupService);
  private readonly chatPanel = inject(ChatPanelStateService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nPort);
  private readonly listHeading = viewChild<ElementRef<HTMLElement>>('listHeading');

  /** This page's own view of the history. */
  readonly feed = this.service.createFeed();
  protected readonly pageSize = HISTORY_PAGE_SIZE;
  protected readonly placeholders = [0, 1, 2, 3];

  private readonly query = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private readonly state = computed(() => filtersFromQuery(name => this.query().get(name)));

  readonly filters = computed(() => this.state().filters);
  readonly page = computed(() => this.state().page);
  readonly viewMode = signal<ViewMode>(readHistoryView());
  protected readonly isFiltered = computed(() => hasActiveFilters(this.filters()));
  protected readonly activeCount = computed(() => activeFilterCount(this.filters()));
  /** Total shown in the header chip; null while the page is loading. */
  protected readonly resultCount = computed(() =>
    this.feed.isLoading() ? null : this.feed.total(),
  );

  /** Chat notices are listed only when this role can open them in the panel. */
  protected readonly visibleItems = computed(() => {
    const items = this.feed.items();
    return this.chatPanel.available() ? items : items.filter(item => !isChatUrl(item.targetUrl));
  });

  /** Result count for the live region, so a filter change is announced. */

  private readonly categoryNames = computed(
    () =>
      new Map(
        this.service
          .categories()
          .map(category => [
            category.code,
            categoryLabel(this.i18n, category.code, category.defaultLabel),
          ]),
      ),
  );

  constructor() {
    effect(() => {
      const { filters, page } = this.state();
      untracked(() => this.feed.showPage(filters, page, HISTORY_PAGE_SIZE));
    });
    effect(() => {
      const ids = this.visibleItems()
        .map(item => chatNotificationAuthorId(item.title))
        .filter((id): id is string => id !== null);
      untracked(() => this.names.request(ids));
    });
    this.service.fetchCategories();
    this.service.connectStream();
    inject(DestroyRef).onDestroy(() => {
      this.service.disconnectStream();
      this.service.releaseFeed(this.feed);
    });
  }

  /** New filters always start again from the first page. */
  applyFilters(filters: NotificationFilters): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: filtersToQuery(filters, 0),
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  clearFilters(): void {
    this.applyFilters(EMPTY_NOTIFICATION_FILTERS);
  }

  /** Moves to another page and takes focus back to the top of the list. */
  setPage(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: filtersToQuery(this.filters(), page),
      queryParamsHandling: 'merge',
    });
    this.listHeading()?.nativeElement.focus();
  }

  reload(): void {
    this.feed.showPage(this.filters(), this.page(), HISTORY_PAGE_SIZE);
  }

  setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    saveHistoryView(mode);
  }

  cardSenderName(item: UserNotification): string | null {
    const authorId = chatNotificationAuthorId(item.title);
    const person = authorId ? this.names.users().get(authorId) : undefined;
    return person ? joinedPersonName(person.firstNames, person.lastNames) : null;
  }

  itemCategory(item: UserNotification): string | null {
    return this.categoryNames().get(item.category ?? 'OTHER') ?? null;
  }

  onNotificationSelected(item: UserNotification): void {
    if (!item.isRead) {
      this.service.markAsRead(item.id);
    }
    // A chat notice opens the panel on its conversation. It never navigates to a chat url.
    if (
      item.targetUrl &&
      !this.chatPanel.openFromUrl(item.targetUrl) &&
      !isChatUrl(item.targetUrl)
    ) {
      void this.router.navigateByUrl(item.targetUrl);
    }
  }
}
