import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericEmptyState,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { UserLookupService } from '../../../admin/data-access/user-lookup.service';
import { ChatPanelStateService } from '../../../chat/data-access/chat-panel-state.service';
import { chatNotificationAuthorId, chatNotificationTitle } from '../../data-access/chat-bell-title';
import type { UserNotification } from '../../data-access/models/notification.model';
import { NotificationsService } from '../../data-access/services/notifications.service';

const PANEL_PAGE_SIZE = 20;

/**
 * Bell trigger and floating history panel.
 * Mount it from the shell when the navbar is allowed to change.
 */
@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [GenericIcon, GenericBadge, GenericButton, GenericEmptyState, GenericSpinner],
  providers: [UserLookupService],
  host: {
    '(document:keydown)': 'onEscape($event)',
  },
  template: `
    <div class="bell">
      <button
        #bellButton
        type="button"
        class="bell__trigger tpi-icon-btn"
        aria-haspopup="true"
        [attr.aria-expanded]="isPanelOpen()"
        [attr.aria-label]="triggerLabel()"
        (click)="toggle()"
      >
        <generic-icon name="bell" [size]="18" />
        @if (service.unreadCount() > 0) {
          <generic-badge class="bell__badge" tone="red" size="sm">
            {{ service.badgeLabel() }}
          </generic-badge>
        }
      </button>

      @if (service.isPanelOpen()) {
        <button
          type="button"
          class="bell__backdrop"
          aria-label="Cerrar notificaciones"
          (click)="service.closePanel()"
        ></button>
        <section
          class="bell__panel"
          role="dialog"
          aria-label="Notificaciones recientes"
          aria-live="polite"
        >
          <header class="bell__header">
            <h2 class="bell__title">Notificaciones</h2>
            <generic-button
              variant="ghost"
              size="sm"
              type="button"
              (click)="service.markAllAsRead()"
            >
              Marcar todas como leídas
            </generic-button>
          </header>

          @if (service.loadError(); as message) {
            <p class="bell__error" role="alert">{{ message }}</p>
          }

          @if (service.isLoading() && service.notifications().length === 0) {
            <generic-spinner label="Cargando notificaciones" />
          } @else if (service.notifications().length === 0) {
            <generic-empty-state
              title="Sin notificaciones"
              description="Cuando haya avisos nuevos, van a aparecer acá."
            />
          } @else {
            <ul class="bell__list">
              @for (item of service.notifications(); track item.id) {
                <li>
                  <button
                    type="button"
                    class="bell__item"
                    [class.bell__item--unread]="!item.isRead"
                    (click)="openItem(item)"
                  >
                    <strong>{{ itemTitle(item) }}</strong>
                    <span>{{ item.body }}</span>
                    <time [attr.datetime]="item.createdAt">{{ formatDate(item.createdAt) }}</time>
                    <span>{{ item.isRead ? 'Leída' : 'No leída' }}</span>
                  </button>
                </li>
              }
            </ul>
            @if (service.hasMore()) {
              <generic-button
                variant="ghost"
                size="sm"
                type="button"
                [disabled]="service.isLoading()"
                (click)="loadMore()"
              >
                Cargar más
              </generic-button>
            }
          }
        </section>
      }
    </div>
  `,
  styles: `
    :host {
      display: inline-block;
      position: relative;
    }

    /* The kit's .tpi-icon-btn draws the square button of the shell topbar; this anchors the badge. */
    .bell__trigger {
      position: relative;
    }

    .bell__badge {
      position: absolute;
      top: 0;
      right: 0;
      pointer-events: none;
    }

    .bell__backdrop {
      position: fixed;
      inset: 0;
      z-index: 20;
      padding: 0;
      border: 0;
      background: transparent;
      cursor: default;
    }

    .bell__panel {
      position: absolute;
      top: calc(100% + 0.5rem);
      right: 0;
      z-index: 21;
      display: grid;
      gap: 0.75rem;
      width: min(24rem, 90vw);
      max-height: 24rem;
      overflow: auto;
      padding: 1rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-surface, #fff);
      color: var(--tpi-text, #1a1a2e);
    }

    .bell__header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .bell__title {
      margin: 0;
      font-size: 1rem;
    }

    .bell__list {
      display: grid;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .bell__item {
      display: grid;
      gap: 0.25rem;
      width: 100%;
      padding: 0.75rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--radius-control, 0.375rem);
      background: transparent;
      color: inherit;
      text-align: left;
      cursor: pointer;
    }

    .bell__item--unread {
      border-color: var(--tpi-danger, #b42318);
    }

    .bell__error {
      margin: 0;
      color: var(--tpi-danger, #b91c1c);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationBellComponent {
  readonly service = inject(NotificationsService);
  private readonly names = inject(UserLookupService);
  private readonly router = inject(Router);
  private readonly chatPanel = inject(ChatPanelStateService);
  private readonly bellButton = viewChild.required<ElementRef<HTMLButtonElement>>('bellButton');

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

  triggerLabel(): string {
    if (this.service.unreadCount() === 0) {
      return 'Centro de notificaciones';
    }
    return `Centro de notificaciones, ${this.service.badgeLabel()} sin leer`;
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
  }

  loadMore(): void {
    this.service.fetchNotifications(this.service.currentPage() + 1, PANEL_PAGE_SIZE);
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

  openItem(item: UserNotification): void {
    this.service.markAsRead(item.id);
    this.service.closePanel();
    // A chat notification opens the floating chat panel on its conversation, not the full page.
    if (item.targetUrl && !this.chatPanel.openFromUrl(item.targetUrl)) {
      void this.router.navigateByUrl(item.targetUrl);
    }
  }

  formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return value;
    }
    return new Intl.DateTimeFormat('es-AR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  }
}
