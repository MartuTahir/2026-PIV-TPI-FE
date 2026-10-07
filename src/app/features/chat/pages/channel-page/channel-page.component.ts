import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericChat,
  GenericChatMessage,
  GenericEmptyState,
  GenericSpinner,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import {
  ATTACHMENT_BLOCKED_MESSAGE,
  CLOSED_CHANNEL_MESSAGE,
  clipboardHasBlockedPayload,
  isConversationClosed,
} from '../../data-access/chat-composer.logic';
import { ChatConnectionService } from '../../data-access/chat-connection.service';
import { toChatRoom, type IncomingChatMessage } from '../../data-access/chat.models';
import { ChatService } from '../../data-access/chat.service';

/** Conversation for one channel. History stays readable when the course channel closes. */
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
    GenericTextarea,
  ],
  template: `
    <section class="thread">
      <header class="thread__header">
        <generic-button variant="ghost" size="sm" type="button" routerLink="/chat">
          Volver a salas
        </generic-button>
        <h2 class="thread__title">{{ roomName() }}</h2>
        <p class="thread__lead">Conversación de texto. Los archivos no están permitidos.</p>
      </header>

      @if (channelsResource.isLoading() && !roomName()) {
        <generic-spinner label="Cargando sala" />
      } @else if (channelsResource.error()) {
        <generic-callout tone="red" title="Error">
          <p>No se pudo cargar la sala.</p>
          <generic-button
            variant="ghost"
            size="sm"
            type="button"
            (click)="channelsResource.reload()"
          >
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

        @if (conversationClosed()) {
          <p class="thread__closed" role="status" aria-live="polite">{{ closedMessage }}</p>
        }

        @if (sendError(); as message) {
          <p class="thread__alert" role="alert">{{ message }}</p>
        }

        @if (attachmentAlert()) {
          <p class="thread__alert" role="alert">{{ attachmentMessage }}</p>
        }

        @if (!authorId()) {
          <generic-callout tone="red" title="Sin sesión">
            <p>Iniciá sesión para enviar mensajes.</p>
          </generic-callout>
        }

        <form
          class="thread__composer"
          (submit)="$event.preventDefault(); send()"
          (dragover)="onDragOver($event)"
          (drop)="onDrop($event)"
          (paste)="onPaste($event)"
        >
          <generic-textarea
            label="Mensaje"
            placeholder="Escribí un mensaje"
            [rows]="3"
            [disabled]="conversationClosed()"
            [attr.aria-disabled]="conversationClosed() ? 'true' : 'false'"
            [value]="draft()"
            (valueChange)="draft.set($event)"
          />
          <generic-button
            type="submit"
            variant="cyan"
            [disabled]="!canSend()"
            [attr.aria-disabled]="conversationClosed() ? 'true' : 'false'"
          >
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
    .thread__lead,
    .thread__closed,
    .thread__alert {
      margin: 0;
    }

    .thread__lead,
    .thread__closed {
      color: var(--tpi-text-secondary, #4b5563);
    }

    .thread__closed {
      padding: 0.75rem 1rem;
      border: 1px solid var(--tpi-warning, #c4921a);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-surface, #fff);
    }

    .thread__alert {
      color: var(--tpi-danger, #b42318);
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
  private readonly connection = inject(ChatConnectionService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly channelId = input<string>();
  readonly channelsResource = this.chat.channels;
  readonly draft = signal('');
  readonly messages = signal<GenericChatMessage[]>([]);
  readonly sendError = signal<string | null>(null);
  readonly attachmentAlert = signal(false);
  readonly closedMessage = CLOSED_CHANNEL_MESSAGE;
  readonly attachmentMessage = ATTACHMENT_BLOCKED_MESSAGE;

  readonly authorId = computed(() => this.auth.currentUser()?.id ?? null);

  readonly room = computed(() => {
    const id = this.channelId();
    const channel = (this.channelsResource.value() ?? []).find(item => item.id === id);
    return channel ? toChatRoom(channel) : null;
  });

  readonly roomName = computed(() => this.room()?.name ?? 'Sala');

  readonly conversationClosed = computed(() => {
    const live = this.connection.channelStatus();
    const sameChannel = !live?.channelId || live.channelId === this.channelId();
    const status = sameChannel && live?.status ? live.status : this.room()?.status;
    const access = sameChannel && live?.access ? live.access : this.room()?.access;
    return isConversationClosed(status, access);
  });

  readonly canSend = computed(
    () =>
      Boolean(this.draft().trim()) &&
      Boolean(this.authorId()) &&
      Boolean(this.channelId()) &&
      !this.conversationClosed(),
  );

  constructor() {
    effect(() => {
      const id = this.channelId();
      if (id) {
        this.connection.open(id);
      }
    });
    effect(() => {
      const rejection = this.connection.rejection();
      if (!rejection) {
        return;
      }
      this.sendError.set(rejectionMessage(rejection));
    });
    effect(() => {
      const message = this.connection.incomingMessage();
      if (!message) {
        return;
      }
      this.appendIncoming(message);
    });
    this.destroyRef.onDestroy(() => {
      this.connection.close();
    });
  }

  onDragOver(event: DragEvent): void {
    if (!clipboardHasBlockedPayload(event.dataTransfer)) {
      return;
    }
    event.preventDefault();
  }

  onDrop(event: DragEvent): void {
    if (!clipboardHasBlockedPayload(event.dataTransfer)) {
      return;
    }
    event.preventDefault();
    this.attachmentAlert.set(true);
  }

  onPaste(event: ClipboardEvent): void {
    if (!clipboardHasBlockedPayload(event.clipboardData)) {
      return;
    }
    event.preventDefault();
    this.attachmentAlert.set(true);
  }

  send(): void {
    const body = this.draft().trim();
    const roomId = this.channelId();
    if (!body || !roomId || !this.canSend()) {
      return;
    }

    this.attachmentAlert.set(false);
    this.sendError.set(null);
    const clientMessageId = this.connection.send(roomId, body);
    if (!clientMessageId || this.connection.transportError()) {
      this.sendError.set(this.connection.transportError() ?? 'No se pudo enviar el mensaje.');
      return;
    }
    this.messages.update(list => [...list, { id: clientMessageId, text: body, from: 'me' }]);
    this.draft.set('');
  }

  private appendIncoming(message: IncomingChatMessage): void {
    if (message.channelId && message.channelId !== this.channelId()) {
      return;
    }
    const text = message.content ?? message.body ?? '';
    if (!text) {
      return;
    }
    const id = message.clientMessageId ?? message.id ?? crypto.randomUUID();
    const from = message.authorId && message.authorId === this.authorId() ? 'me' : 'them';
    this.messages.update(list => {
      if (list.some(item => item.id === id)) {
        return list;
      }
      return [...list, { id, text, from }];
    });
  }
}

function rejectionMessage(error: { status?: number; code?: string; detail?: string }): string {
  if (error.code === 'UNSUPPORTED_CONTENT' || error.status === 422) {
    return 'El mensaje no es válido.';
  }
  if (error.code === 'RATE_LIMITED' || error.status === 429) {
    return 'Demasiados mensajes. Esperá un momento.';
  }
  if (error.code === 'ROOM_CLOSED' || error.status === 403) {
    return 'No tenés permiso para enviar en este canal.';
  }
  if (error.detail) {
    return error.detail;
  }
  return 'No se pudo enviar el mensaje.';
}
