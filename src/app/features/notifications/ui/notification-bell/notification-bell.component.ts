import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericEmptyState,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { UserLookupService } from '../../../admin/data-access/user-lookup.service';
import { ChatPanelStateService } from '../../../chat/data-access/chat-panel-state.service';
import { chatNotificationAuthorId, chatNotificationTitle } from '../../data-access/chat-bell-title';
import {
  isActionExecuted,
  type UserNotification,
} from '../../data-access/models/notification.model';
import { categoryLabel } from '../../data-access/notification-category-label';
import {
  EMPTY_NOTIFICATION_FILTERS,
  hasActiveFilters,
  type NotificationFilters,
} from '../../data-access/notification-filters';
import { NotificationsService } from '../../data-access/services/notifications.service';
import { NotificationFiltersComponent } from '../notification-filters/notification-filters.component';

const PANEL_PAGE_SIZE = 20;
const HISTORY_ROUTE = '/notifications';
const PREFERENCES_ROUTE = '/profile';

/**
 * Bell trigger and floating history panel, with the compact filters.
 * Mount it from the shell when the navbar is allowed to change.
 */
@Component({
  selector: 'app-notification-bell',
  imports: [
    GenericIcon,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericEmptyState,
    GenericSpinner,
    NotificationFiltersComponent,
    TPipe,
  ],
  providers: [UserLookupService],
  host: {
    '(document:keydown)': 'onEscape($event)',
  },
  templateUrl: './notification-bell.component.html',
  styleUrl: './notification-bell.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationBellComponent {
  readonly service = inject(NotificationsService);
  private readonly i18n = inject(I18nPort);
  private readonly names = inject(UserLookupService);
  private readonly router = inject(Router);
  private readonly chatPanel = inject(ChatPanelStateService);
  private readonly toast = inject(ToastService);
  private readonly bellButton = viewChild.required<ElementRef<HTMLButtonElement>>('bellButton');

  /** ID of the notification currently executing a direct action, or null if none. */
  protected readonly executingActionId = signal<string | null>(null);

  /** The panel shows a list narrowed by the user, so "empty" means "nothing matches". */
  protected readonly isFiltered = computed(() => hasActiveFilters(this.service.filters()));

  protected readonly triggerLabel = computed(() =>
    this.service.unreadCount() === 0
      ? this.i18n.t('notifications.bell.trigger')
      : this.i18n.t('notifications.bell.triggerWithUnread', { count: this.service.badgeLabel() }),
  );

  /** Category name per code, in the active language. */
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
      const ids = this.service
        .notifications()
        .map(item => chatNotificationAuthorId(item.title))
        .filter((id): id is string => id !== null);
      this.names.request(ids);
    });
    this.service.fetchUnreadCount();
    this.service.connectStream();
    inject(DestroyRef).onDestroy(() => {
      this.service.disconnectStream();
    });
  }

  isPanelOpen(): boolean {
    return this.service.isPanelOpen();
  }

  /** Closes the open panel and returns focus to the bell (BDD scenario 3). */
  onEscape(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !this.isPanelOpen()) {
      return;
    }
    event.preventDefault();
    this.service.closePanel();
    this.bellButton().nativeElement.focus();
  }

  toggle(): void {
    if (this.service.isPanelOpen()) {
      this.service.closePanel();
      return;
    }
    this.service.openPanel();
    this.service.fetchNotifications(0, PANEL_PAGE_SIZE);
    this.service.fetchCategories();
  }

  loadMore(): void {
    this.service.fetchNotifications(this.service.currentPage() + 1, PANEL_PAGE_SIZE);
  }

  applyFilters(filters: NotificationFilters): void {
    this.service.setFilters(filters, PANEL_PAGE_SIZE);
  }

  clearFilters(): void {
    this.applyFilters(EMPTY_NOTIFICATION_FILTERS);
  }

  /** Leaves the panel for the full history page. */
  openHistory(): void {
    this.service.closePanel();
    void this.router.navigateByUrl(HISTORY_ROUTE);
  }

  itemTitle(item: UserNotification): string {
    const authorId = chatNotificationAuthorId(item.title);
    if (!authorId) {
      return item.title;
    }
    const person = this.names.users().get(authorId);
    const name = person ? `${person.firstNames} ${person.lastNames}`.trim() : null;
    return chatNotificationTitle(item.title, name);
  }

  /** Category name of an item, or null while the categories are not loaded. */
  itemCategory(item: UserNotification): string | null {
    return this.categoryNames().get(item.category ?? 'OTHER') ?? null;
  }

  openItem(item: UserNotification): void {
    this.service.markAsRead(item.id);
    this.service.closePanel();
    // A chat notification opens the floating chat panel on its conversation, not the full page.
    if (item.targetUrl && !this.chatPanel.openFromUrl(item.targetUrl)) {
      void this.router.navigateByUrl(item.targetUrl);
    }
  }

  protected isActionDisabled(item: UserNotification): boolean {
    return this.executingActionId() === item.id || isActionExecuted(item);
  }

  protected getActionLabel(item: UserNotification): string {
    if (isActionExecuted(item)) {
      return this.i18n.t('notifications.actionExecuted');
    }
    return item.actionLabel ?? this.i18n.t('notifications.executeAction');
  }

  protected onExecuteAction(event: MouseEvent, item: UserNotification): void {
    event.stopPropagation();
    if (this.isActionDisabled(item)) {
      return;
    }

    this.executingActionId.set(item.id);
    this.service.executeAction(item.id).subscribe({
      next: response => {
        this.executingActionId.set(null);
        this.toast.success(response.message ?? this.i18n.t('notifications.actionSuccess'));
        this.service.markAsRead(item.id);
        this.service.fetchNotifications(0, PANEL_PAGE_SIZE);
      },
      error: (err: HttpErrorResponse) => {
        this.executingActionId.set(null);
        const detail =
          typeof err.error === 'object' && err.error !== null && 'detail' in err.error
            ? String((err.error as { detail?: unknown }).detail)
            : undefined;
        this.toast.error(detail ?? this.i18n.t('notifications.actionError'));
      },
    });
  }

  openPreferences(): void {
    this.service.closePanel();
    void this.router.navigateByUrl(PREFERENCES_ROUTE);
  }

  formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return value;
    }
    return new Intl.DateTimeFormat(this.i18n.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  }
}
