import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ChatService } from '../../data-access/chat.service';
import type { ChatRoom } from '../../data-access/chat.models';

/** Lists chat rooms from `GET /api/notifications/chat/rooms`. */
@Component({
  selector: 'app-channel-list-page',
  standalone: true,
  imports: [GenericEmptyState, GenericCallout, GenericButton, GenericSpinner],
  template: `
    <section class="rooms">
      <header class="rooms__header">
        <div class="rooms__header-main">
          <div>
            <h2 class="rooms__title">Chat</h2>
            <p class="rooms__lead">
              Salas disponibles. El historial de mensajes todavía no está en el backend.
            </p>
          </div>
          @if (isProfessorOrAdmin()) {
            <generic-button variant="secondary" size="sm" type="button" (click)="goToAppeals()">
              Bandeja de Apelaciones
            </generic-button>
          }
        </div>
      </header>

      @if (roomsResource.isLoading()) {
        <generic-spinner label="Cargando salas" />
      } @else if (roomsResource.error()) {
        <generic-callout tone="red" title="Error">
          <p>No se pudieron cargar las salas.</p>
          <generic-button variant="ghost" size="sm" type="button" (click)="roomsResource.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else if ((roomsResource.value()?.length ?? 0) === 0) {
        <generic-empty-state
          title="Sin salas"
          description="Cuando el servicio de chat publique salas, van a aparecer acá."
        />
      } @else {
        <ul class="rooms__list">
          @for (room of roomsResource.value() ?? []; track room.id) {
            <li>
              <button type="button" class="rooms__item" (click)="open(room)">
                <strong>{{ room.name }}</strong>
              </button>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }

    .rooms {
      display: grid;
      gap: 1rem;
      max-width: 40rem;
    }

    .rooms__header-main {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .rooms__title,
    .rooms__lead {
      margin: 0;
    }

    .rooms__lead {
      color: var(--tpi-text-secondary, #4b5563);
    }

    .rooms__list {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .rooms__item {
      display: grid;
      width: 100%;
      padding: 1rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-surface, #fff);
      color: var(--tpi-text, #1a1a2e);
      text-align: left;
      cursor: pointer;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelListPageComponent {
  private readonly chat = inject(ChatService);
  private readonly router = inject(Router);
  private readonly tokenStore = inject(TokenStoreService);

  readonly roomsResource = this.chat.rooms;

  readonly isProfessorOrAdmin = computed(() => {
    const roles = this.tokenStore.roles();
    return roles.includes('PROFESSOR') || roles.includes('ADMIN');
  });

  open(room: ChatRoom): void {
    void this.router.navigate(['/chat', room.id]);
  }

  goToAppeals(): void {
    void this.router.navigate(['/chat', 'appeals']);
  }
}
