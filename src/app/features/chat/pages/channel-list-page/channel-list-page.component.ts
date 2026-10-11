import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { TokenStoreService } from '../../../../core/services/token-store.service';
import { conversationKindLabel, Conversation } from '../../data-access/chat.models';
import { ChatService } from '../../data-access/chat.service';

/** Lists the rooms `GET /api/notifications/chat/conversations` still shows to the signed-in user. */
@Component({
  selector: 'app-channel-list-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericEmptyState,
    GenericCallout,
    GenericButton,
    GenericSpinner,
    GenericBadge,
  ],
  template: `
    <section class="rooms">
      <header class="rooms__header">
        <div class="rooms__header-main">
          <div>
            <h2 class="rooms__title">Chat</h2>
            <p class="rooms__lead">
              Salas que ya podés ver, incluidas las conversaciones 1 a 1. Si el curso está inactivo,
              la fila sigue y no se puede escribir.
            </p>
          </div>
          @if (isProfessorOrAdmin()) {
            <generic-button variant="secondary" size="sm" type="button" routerLink="/chat/appeals">
              Bandeja de Apelaciones
            </generic-button>
          }
        </div>
      </header>

      @if (conversations.isLoading()) {
        <generic-spinner label="Cargando salas" />
      } @else if (conversations.error()) {
        <generic-callout tone="red" title="Error">
          <p>No se pudieron cargar las salas.</p>
          <generic-button variant="ghost" size="sm" type="button" (click)="conversations.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else if (visibleRooms().length === 0) {
        <generic-empty-state
          title="Sin salas"
          description="Cuando se abra una conversación con un compañero, un profesor o el equipo, va a aparecer acá."
        />
      } @else {
        <ul class="rooms__list">
          @for (room of visibleRooms(); track room.id) {
            <li>
              <a
                class="rooms__item"
                [routerLink]="roomRoute(room)"
                [attr.aria-label]="'Abrir sala ' + conversationKindLabel(room.kind)"
              >
                <strong>{{ conversationKindLabel(room.kind) }}</strong>
                <generic-badge [tone]="room.canWrite ? 'success' : 'gold'" size="sm">
                  {{ room.canWrite ? 'Abierta' : 'Solo lectura' }}
                </generic-badge>
              </a>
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
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      width: 100%;
      padding: 1rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-surface, #fff);
      color: var(--tpi-text, #1a1a2e);
      text-align: left;
      text-decoration: none;
      cursor: pointer;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelListPageComponent {
  private readonly chat = inject(ChatService);
  private readonly tokenStore = inject(TokenStoreService);

  readonly conversations = this.chat.conversations;
  readonly conversationKindLabel = conversationKindLabel;
  readonly visibleRooms = computed(() =>
    (this.conversations.value() ?? []).filter(room => room.access !== 'HIDDEN'),
  );

  readonly isProfessorOrAdmin = computed(() => {
    const roles = this.tokenStore.roles();
    return roles.includes('PROFESSOR') || roles.includes('ADMIN');
  });

  /** A student-teacher room opens the institutional view; the rest, the generic one. */
  roomRoute(room: Conversation): string[] {
    return room.kind === 'STUDENT_TEACHER' ? ['/chat/direct', room.id] : ['/chat', room.id];
  }
}
