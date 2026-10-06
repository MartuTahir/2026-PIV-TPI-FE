import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericChat,
  GenericChatMessage,
  GenericEmptyState,
  GenericInput,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { ChatService } from '../../data-access/chat.service';

/** Conversation for one room. Send is live; history is local until the backend lists messages. */
@Component({
  selector: 'app-channel-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericEmptyState,
    GenericCallout,
    GenericButton,
    GenericSpinner,
    GenericChat,
    GenericInput,
  ],
  template: `
    <section class="thread">
      <header class="thread__header">
        <generic-button variant="ghost" size="sm" type="button" routerLink="/chat">
          Volver a salas
        </generic-button>
        <h2 class="thread__title">{{ roomName() }}</h2>
        <p class="thread__lead">
          Los mensajes enviados se ven en esta sesión. El backend todavía no devuelve el historial.
        </p>
      </header>

      @if (roomsResource.isLoading() && !roomName()) {
        <generic-spinner label="Cargando sala" />
      } @else if (roomsResource.error()) {
        <generic-callout tone="red" title="Error">
          <p>No se pudo cargar la sala.</p>
          <generic-button variant="ghost" size="sm" type="button" (click)="roomsResource.reload()">
            Reintentar
          </generic-button>
        </generic-callout>
      } @else if (!channelId()) {
        <generic-empty-state
          title="Sala no indicada"
          description="Volvé al listado y elegí una sala."
        />
      } @else {
        <generic-chat
          class="thread__chat"
          [name]="roomName()"
          tone="cyan"
          [messages]="messages()"
        />

        @if (blockedNotice()) {
          <generic-callout tone="gold" title="Mensaje bloqueado">
            <p>La moderación rechazó el texto. Probá con otro mensaje.</p>
          </generic-callout>
        }

        @if (sendError(); as message) {
          <generic-callout tone="red" title="No se pudo enviar">
            <p>{{ message }}</p>
          </generic-callout>
        }

        @if (!authorId()) {
          <generic-callout tone="red" title="Sin sesión">
            <p>Iniciá sesión para enviar mensajes.</p>
          </generic-callout>
        }

        <form class="thread__composer" (submit)="$event.preventDefault(); send()">
          <generic-input
            placeholder="Escribí un mensaje"
            [value]="draft()"
            (valueChange)="draft.set($event)"
          />
          <generic-button type="submit" variant="cyan" [disabled]="!canSend()">
            Enviar
          </generic-button>
        </form>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }

    .thread {
      display: grid;
      gap: 1rem;
      max-width: 48rem;
    }

    .thread__header {
      display: grid;
      gap: 0.5rem;
    }

    .thread__title,
    .thread__lead {
      margin: 0;
    }

    .thread__lead {
      color: var(--tpi-text-secondary, #4b5563);
    }

    .thread__composer {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.75rem;
      align-items: end;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelPageComponent {
  private readonly chat = inject(ChatService);
  private readonly auth = inject(AuthService);

  readonly channelId = input<string>();
  readonly roomsResource = this.chat.rooms;
  readonly draft = signal('');
  readonly messages = signal<GenericChatMessage[]>([]);
  readonly sending = signal(false);
  readonly sendError = signal<string | null>(null);
  readonly blockedNotice = signal(false);

  readonly authorId = computed(() => this.auth.currentUser()?.id ?? null);

  readonly roomName = computed(() => {
    const id = this.channelId();
    const rooms = this.roomsResource.value() ?? [];
    return rooms.find(room => room.id === id)?.name ?? 'Sala';
  });

  readonly canSend = computed(
    () => Boolean(this.draft().trim()) && Boolean(this.authorId()) && !this.sending(),
  );

  send(): void {
    const body = this.draft().trim();
    const authorId = this.authorId();
    const roomId = this.channelId();
    if (!body || !authorId || !roomId || this.sending()) {
      return;
    }

    this.sending.set(true);
    this.sendError.set(null);
    this.blockedNotice.set(false);

    this.chat.sendMessage({ roomId, authorId, body }).subscribe({
      next: dto => {
        this.sending.set(false);
        if (dto.blocked) {
          this.blockedNotice.set(true);
          return;
        }
        this.messages.update(list => [
          ...list,
          { id: crypto.randomUUID(), text: dto.body, from: 'me' },
        ]);
        this.draft.set('');
      },
      error: () => {
        this.sending.set(false);
        this.sendError.set('No se pudo enviar el mensaje.');
      },
    });
  }
}
