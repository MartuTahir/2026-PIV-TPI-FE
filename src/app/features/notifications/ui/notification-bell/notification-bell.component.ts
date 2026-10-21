import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericPopover,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { CountBubbleDirective } from '../../../../shared/ui/count-bubble/count-bubble.directive';
import { UserLookupService } from '../../../admin/data-access/user-lookup.service';
import { isChatUrl } from '../../../chat/data-access/chat-notification-target';
import { isPlaceholderPersonName, joinedPersonName } from '../../../chat/data-access/person-name';
import { ChatPanelStateService } from '../../../chat/data-access/chat-panel-state.service';
import {
  chatNotificationAuthorId,
  chatNotificationTitle,
  visibleNoticeBody,
} from '../../data-access/chat-bell-title';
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

/** Item texts the panel clamps to two lines. */
const CLAMPED_TEXT = '.bell-clamp';

/** Whether a rendered item has a title or body cut by the two-line clamp. */
export function isClamped(item: Element): boolean {
  return [...item.querySelectorAll<HTMLElement>(CLAMPED_TEXT)].some(
    text => text.scrollHeight > text.clientHeight + 1,
  );
}

/** Items in the lower half of the panel open their full card upwards, so it stays visible. */
function opensAbove(item: Element): boolean {
  const panel = item.closest('.bell-panel');
  if (!panel) return false;
  const itemBox = item.getBoundingClientRect();
  const panelBox = panel.getBoundingClientRect();
  return itemBox.top - panelBox.top > panelBox.bottom - itemBox.bottom;
}

/** Focus that came from the keyboard; a mouse click already shows the card through hover. */
function isKeyboardFocus(element: Element): boolean {
  try {
    return element.matches(':focus-visible');
  } catch {
    return true;
  }
}

/** Item whose full text floats over the list, and whether it opens upwards. */
interface PeekState {
  readonly id: string;
  readonly above: boolean;
}

/**
 * Bell trigger and floating history panel, with the compact filters. The kit GenericPopover
 * anchors the panel and handles Escape, outside clicks and the focus return to the bell.
 * Mount it from the shell when the navbar is allowed to change.
 */
@Component({
  selector: 'app-notification-bell',
  imports: [
    GenericIcon,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericPopover,
    GenericSpinner,
    NgTemplateOutlet,
    CountBubbleDirective,
    NotificationFiltersComponent,
    TPipe,
  ],
  providers: [UserLookupService],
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

  /**
   * Chat notices stay in the list only for a role that has the panel. Anyone else
   * would have nowhere to open them.
   */
  protected readonly visibleNotifications = computed(() => {
    const items = this.service.notifications();
    return this.chatPanel.available() ? items : items.filter(item => !isChatUrl(item.targetUrl));
  });

  /** ID of the notification currently executing a direct action, or null if none. */
  protected readonly executingActionId = signal<string | null>(null);

  /**
   * Full card of a clamped item, shown over the list while the pointer is on the item or the
   * item has keyboard focus.
   */
  protected readonly peek = signal<PeekState | null>(null);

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

  /**
   * Follows the popover: opening loads the first page and the categories; closing (the bell,
   * Escape or a click outside, which also returns the focus to the bell) closes the panel.
   */
  onOpenChange(open: boolean): void {
    this.peek.set(null);
    if (!open) {
      this.service.closePanel();
      return;
    }
    if (this.service.isPanelOpen()) return;
    this.service.openPanel();
    this.service.fetchNotifications(0, PANEL_PAGE_SIZE);
    this.service.fetchCategories();
  }

  /** Asks again for the first page after a failed load. */
  retry(): void {
    this.service.fetchNotifications(0, PANEL_PAGE_SIZE);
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

  itemBody(item: UserNotification): string {
    return visibleNoticeBody(item.body);
  }

  itemTitle(item: UserNotification): string {
    const authorId = chatNotificationAuthorId(item.title);
    const person = authorId ? this.names.users().get(authorId) : undefined;
    const name = person ? joinedPersonName(person.firstNames, person.lastNames) : null;
    const title = chatNotificationTitle(item.title, name, item.notificationType);
    if (name && isPlaceholderPersonName(title)) return name;
    return isPlaceholderPersonName(title) ? this.i18n.t('notifications.untitled') : title;
  }

  /** Category name of an item, or null while the categories are not loaded. */
  itemCategory(item: UserNotification): string | null {
    return this.categoryNames().get(item.category ?? 'OTHER') ?? null;
  }

  /** Shows the full card of an item whose title or body is cut. */
  showPeek(item: UserNotification, event: Event): void {
    const element = event.currentTarget;
    if (!(element instanceof Element)) return;
    if (event.type === 'focus' && !isKeyboardFocus(element)) return;
    if (!isClamped(element)) {
      this.peek.set(null);
      return;
    }
    this.peek.set({ id: item.id, above: opensAbove(element) });
  }

  hidePeek(item: UserNotification): void {
    if (this.peek()?.id === item.id) {
      this.peek.set(null);
    }
  }

  openItem(item: UserNotification): void {
    this.peek.set(null);
    this.service.markAsRead(item.id);
    this.service.closePanel();
    // A chat notice opens this panel on its conversation, including the mentioned message.
    // A role without the panel never reaches this click: those notices are not listed.
    if (
      item.targetUrl &&
      !this.chatPanel.openFromUrl(item.targetUrl) &&
      !isChatUrl(item.targetUrl)
    ) {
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
    void this.router.navigate(['/profile'], { queryParams: { tab: 'security' } });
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
