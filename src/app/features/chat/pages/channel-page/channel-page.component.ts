import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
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
  describeChatSendFailure,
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
        <p class="thread__connection" role="status" aria-live="polite">{{ connectionLabel() }}</p>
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
          <p id="chat-closed-banner" class="thread__closed" role="status" aria-live="polite">
            {{ closedMessage }}
          </p>
        }

        @if (rateLimitText(); as message) {
          <p class="thread__alert" role="alert">{{ message }}</p>
        } @else if (sendError(); as message) {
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
            #composer
            label="Mensaje"
            placeholder="Escribí un mensaje"
            [rows]="3"
            [disabled]="conversationClosed()"
            [attr.aria-disabled]="conversationClosed() ? 'true' : 'false'"
            [attr.aria-describedby]="conversationClosed() ? 'chat-closed-banner' : null"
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
    .thread__closed,
    .thread__connection {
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
  readonly retryAfterSeconds = signal(0);
  readonly closedByServer = signal(false);
  readonly attachmentAlert = signal(false);
  readonly closedMessage = CLOSED_CHANNEL_MESSAGE;
  readonly attachmentMessage = ATTACHMENT_BLOCKED_MESSAGE;

  private readonly composer = viewChild('composer', { read: ElementRef });

  readonly authorId = computed(() => this.auth.currentUser()?.id ?? null);

  readonly room = computed(() => {
    const id = this.channelId();
    const channel = (this.channelsResource.value() ?? []).find(item => item.id === id);
    return channel ? toChatRoom(channel) : null;
  });

  readonly roomName = computed(() => this.room()?.name ?? 'Sala');

  readonly conversationClosed = computed(() => {
    if (this.closedByServer()) {
      return true;
    }
    const live = this.connection.channelStatus();
    const liveMatches = live?.channelId === this.channelId();
    const status = liveMatches && live?.status ? live.status : this.room()?.status;
    const access = liveMatches && live?.access ? live.access : this.room()?.access;
    return isConversationClosed(status, access);
  });

  readonly rateLimitText = computed(() => {
    const seconds = this.retryAfterSeconds();
    return seconds > 0 ? `Esperá ${seconds} segundos antes de enviar de nuevo.` : null;
  });

  readonly connectionLabel = computed(() => {
    switch (this.connection.linkState()) {
      case 'connected':
        return 'Conectado';
      case 'reconnecting':
        return 'Reconectando…';
      default:
        return 'Sin conexión';
    }
  });

  readonly canSend = computed(
    () =>
      Boolean(this.draft().trim()) &&
      Boolean(this.authorId()) &&
      Boolean(this.channelId()) &&
      !this.conversationClosed() &&
      this.retryAfterSeconds() === 0,
  );

  constructor() {
    effect(() => {
      const id = this.channelId();
      this.closedByServer.set(false);
      this.messages.set([]);
      if (!id) {
        return;
      }
      this.connection.open(id);
    });
    effect(() => {
      const rejection = this.connection.rejection();
      if (!rejection) {
        return;
      }
      const failure = describeChatSendFailure(rejection);
      if (failure.closesRoom) {
        this.closedByServer.set(true);
        this.sendError.set(null);
        return;
      }
      if (failure.retryAfterSeconds !== null) {
        this.beginCooldown(failure.retryAfterSeconds);
        this.sendError.set(null);
        return;
      }
      this.sendError.set(failure.text);
    });
    effect(() => {
      const message = this.connection.incomingMessage();
      if (!message) {
        return;
      }
      this.appendIncoming(message);
    });
    effect(() => {
      const closed = this.conversationClosed();
      const host = this.composer()?.nativeElement as HTMLElement | undefined;
      const field = host?.querySelector('textarea');
      if (!field) {
        return;
      }
      field.setAttribute('aria-disabled', closed ? 'true' : 'false');
      if (closed) {
        field.setAttribute('aria-describedby', 'chat-closed-banner');
        return;
      }
      field.removeAttribute('aria-describedby');
    });
    this.destroyRef.onDestroy(() => {
      this.stopCooldown();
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
    if (!clientMessageId) {
      this.sendError.set(this.connection.transportError() ?? 'No se pudo enviar el mensaje.');
    }
  }

  private appendIncoming(message: IncomingChatMessage): void {
    if (message.channelId && message.channelId !== this.channelId()) {
      return;
    }
    if (message.authorId === this.authorId() && this.connection.clearPendingIfEcho(message.body)) {
      this.draft.set('');
    }
    const from = message.authorId && message.authorId === this.authorId() ? 'me' : 'them';
    this.messages.update(list => {
      if (list.some(item => item.id === message.messageId)) {
        return list;
      }
      return [...list, { id: message.messageId, text: message.body, from }];
    });
  }

  private cooldownTimer: ReturnType<typeof setInterval> | null = null;

  private beginCooldown(seconds: number): void {
    this.stopCooldown();
    this.retryAfterSeconds.set(seconds);
    this.cooldownTimer = setInterval(() => {
      const next = this.retryAfterSeconds() - 1;
      if (next <= 0) {
        this.stopCooldown();
        return;
      }
      this.retryAfterSeconds.set(next);
    }, 1000);
  }

  private stopCooldown(): void {
    if (this.cooldownTimer) {
      clearInterval(this.cooldownTimer);
      this.cooldownTimer = null;
    }
    this.retryAfterSeconds.set(0);
  }
}
