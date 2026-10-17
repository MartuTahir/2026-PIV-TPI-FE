import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { ChatPanelStateService } from '../../../chat/data-access/chat-panel-state.service';
import type { UserNotification } from '../../data-access/models/notification.model';
import { NotificationsService } from '../../data-access/services/notifications.service';
import { NotificationCardComponent } from '../../ui/notification-card/notification-card.component';

const HISTORY_PAGE_SIZE = 20;

/** Full notification history for `/notifications`. */
@Component({
  selector: 'app-notifications-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    NotificationCardComponent,
  ],
  template: `
    <section class="history">
      <header class="history__header">
        <div>
          <h2 class="history__title">Notificaciones</h2>
          <p class="history__lead">Historial de avisos de tu cuenta.</p>
        </div>
        <generic-button variant="ghost" size="sm" type="button" (click)="service.markAllAsRead()">
          Marcar todas como leídas
        </generic-button>
      </header>

      @if (service.loadError(); as message) {
        <generic-callout tone="red" title="Error">
          <p>{{ message }}</p>
          <generic-button variant="ghost" size="sm" type="button" (click)="reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      }

      @if (service.isLoading() && service.notifications().length === 0) {
        <generic-spinner label="Cargando notificaciones" />
      } @else if (service.notifications().length === 0) {
        <generic-empty-state
          title="Sin notificaciones"
          description="Cuando haya avisos nuevos, van a aparecer acá."
        />
      } @else {
        <ul class="history__list">
          @for (item of service.notifications(); track item.id) {
            <li>
              <app-notification-card
                [item]="item"
                (actionSelected)="onNotificationSelected($event)"
              />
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
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }

    .history {
      display: grid;
      gap: 1rem;
      max-width: 40rem;
    }

    .history__header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .history__title,
    .history__lead {
      margin: 0;
    }

    .history__lead {
      color: var(--tpi-text-secondary, #4b5563);
    }

    .history__list {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsPageComponent {
  readonly service = inject(NotificationsService);
  private readonly router = inject(Router);
  private readonly chatPanel = inject(ChatPanelStateService);

  constructor() {
    this.service.fetchNotifications(0, HISTORY_PAGE_SIZE);
    this.service.connectStream();
    inject(DestroyRef).onDestroy(() => {
      this.service.disconnectStream();
    });
  }

  reload(): void {
    this.service.fetchNotifications(0, HISTORY_PAGE_SIZE);
  }

  loadMore(): void {
    this.service.fetchNotifications(this.service.currentPage() + 1, HISTORY_PAGE_SIZE);
  }

  onNotificationSelected(item: UserNotification): void {
    if (!item.isRead) {
      this.service.markAsRead(item.id);
    }
    // A chat notification opens the floating chat panel on its conversation, not the full page.
    if (item.targetUrl && !this.chatPanel.openFromUrl(item.targetUrl)) {
      void this.router.navigateByUrl(item.targetUrl);
    }
  }
}
