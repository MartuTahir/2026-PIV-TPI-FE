import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericChat,
  GenericChatMessage,
  GenericEmptyState,
  GenericIcon,
  GenericInput,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { ChatChannelStateService } from '../../data-access/chat-channel-state.service';
import { ConnectionStatus } from '../../data-access/chat-connection.models';
import { ChatPeopleDirectory } from '../../data-access/chat-people-directory';
import { conversationKindLabel, LocalChatMessage } from '../../data-access/chat.models';
import { ChatService } from '../../data-access/chat.service';
import { ConnectionStatusBannerComponent } from '../../ui/connection-status-banner/connection-status-banner.component';
import { OfficialSupportBannerComponent } from '../../ui/official-support-banner/official-support-banner.component';
import { PresenceIndicatorComponent } from '../../ui/presence-indicator/presence-indicator.component';
import {
  ChatMessageAppealModalComponent,
  ChatMessageAppealPayload,
} from '../../ui/chat-message-appeal-modal/chat-message-appeal-modal.component';

/**
 * Conversation page for an active chat room.
 *
 * Implements HU 4/4 and RF-CHT-12:
 * - Neutral blocked message display (Strict Opacity).
 * - Author remediation controls (Retry, Edit, Discard).
 * - Real-time state synchronization via ChatChannelStateService.
 * - WCAG 2.2 AA compliant announcements and keyboard navigation.
 */
@Component({
  selector: 'app-channel-page',
  standalone: true,
  imports: [
    RouterLink,
    TPipe,
    GenericEmptyState,
    GenericCallout,
    GenericBadge,
    GenericButton,
    GenericSpinner,
    GenericChat,
    GenericIcon,
    GenericInput,
    ChatMessageAppealModalComponent,
    ConnectionStatusBannerComponent,
    OfficialSupportBannerComponent,
    PresenceIndicatorComponent,
  ],
  template: `
    <section class="thread">
      <header class="thread__header">
        <generic-button variant="ghost" size="sm" type="button" routerLink="/chat">
          {{ 'chat.channel.backToRooms' | t }}
        </generic-button>
        <div class="thread__title-row">
          <h2 class="thread__title">{{ roomName() }}</h2>
          <app-presence-indicator
            [status]="bannerStatus()"
            [participants]="participants()"
            [available]="presenceAvailable()"
          />
        </div>
        <p class="thread__lead">
          {{ 'chat.channel.historyNotice' | t }}
        </p>
        <app-connection-status-banner [status]="bannerStatus()" />
        @if (isAdminSupport()) {
          <app-official-support-banner />
        }
      </header>

      @if (roomsResource.isLoading() && !roomName()) {
        <generic-spinner [label]="'chat.channel.loadingRoom' | t" />
      } @else if (roomsResource.error()) {
        <generic-callout tone="red" [title]="'chat.channel.errorTitle' | t">
          <p>{{ 'chat.channel.loadError' | t }}</p>
          <generic-button variant="ghost" size="sm" type="button" (click)="roomsResource.reload()">
            {{ 'chat.channel.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (!channelId()) {
        <generic-empty-state
          [title]="'chat.channel.missingChannelTitle' | t"
          [description]="'chat.channel.missingChannelDescription' | t"
        />
      } @else {
        <generic-chat
          class="thread__chat"
          [name]="roomName()"
          tone="primary"
          [status]="chatStatus()"
          [messages]="chatMessages()"
        >
          @if (blockedMessages().length > 0) {
            <div
              class="thread__blocked-container"
              role="region"
              [attr.aria-label]="'chat.channel.blockedBannerTitle' | t"
            >
              @for (blocked of blockedMessages(); track blocked.clientMessageId) {
                <div class="thread__blocked-card" role="alert" aria-live="polite">
                  <generic-callout tone="gold" [title]="'chat.channel.blockedBannerTitle' | t">
                    <p class="thread__blocked-notice">
                      {{ blocked.displayMessage ?? ('chat.channel.blockedNotice' | t) }}
                    </p>
                    <div class="thread__blocked-actions">
                      <generic-button
                        variant="secondary"
                        size="sm"
                        type="button"
                        [attr.aria-label]="'chat.channel.actionRetryAria' | t"
                        (click)="retry(blocked.clientMessageId)"
                      >
                        {{ 'chat.channel.actionRetry' | t }}
                      </generic-button>
                      <generic-button
                        variant="ghost"
                        size="sm"
                        type="button"
                        [attr.aria-label]="'chat.channel.actionEditAria' | t"
                        (click)="startEditing(blocked)"
                      >
                        {{ 'chat.channel.actionEdit' | t }}
                      </generic-button>
                      @if (isAppealPending(blocked.id)) {
                        <generic-badge
                          tone="neutral"
                          appearance="outline"
                          size="sm"
                          [attr.aria-label]="'chat.appeal.pendingAria' | t"
                        >
                          <span class="thread__appeal-badge">
                            <generic-icon
                              name="clock"
                              [size]="14"
                              [label]="'chat.appeal.pendingAria' | t"
                            />
                            <span>{{ 'chat.appeal.pendingLabel' | t }}</span>
                          </span>
                        </generic-badge>
                      } @else {
                        <generic-button
                          variant="ghost"
                          size="sm"
                          type="button"
                          [attr.aria-label]="'chat.channel.actionAppealAria' | t"
                          (click)="openAppeal(blocked)"
                        >
                          {{ 'chat.channel.actionAppeal' | t }}
                        </generic-button>
                      }
                      <generic-button
                        variant="danger"
                        size="sm"
                        type="button"
                        [attr.aria-label]="'chat.channel.actionDiscardAria' | t"
                        (click)="discard(blocked.clientMessageId)"
                      >
                        {{ 'chat.channel.actionDiscard' | t }}
                      </generic-button>
                    </div>
                  </generic-callout>
                </div>
              }
            </div>
          }
        </generic-chat>

        @if (!authorId()) {
          <generic-callout tone="red" [title]="'chat.channel.errorTitle' | t">
            <p>{{ 'chat.channel.unauthenticated' | t }}</p>
          </generic-callout>
        }

        @if (editingMessage()) {
          <div class="thread__editing-bar" role="status">
            <span class="thread__editing-label">
              {{ 'chat.channel.editingTitle' | t }}
            </span>
            <generic-button
              variant="quiet"
              size="sm"
              type="button"
              [attr.aria-label]="'chat.channel.cancelEdit' | t"
              (click)="cancelEditing()"
            >
              {{ 'chat.channel.cancelEdit' | t }}
            </generic-button>
          </div>
        }

        @if (accessResource.value(); as room) {
          @if (!room.canWrite) {
            <generic-callout tone="gold" title="Sala cerrada">
              <p>Se puede ver la conversación y no se puede escribir.</p>
            </generic-callout>
          }
        }

        <form
          class="thread__composer"
          (submit)="$event.preventDefault(); send()"
          (keydown.escape)="cancelEditing()"
        >
          <generic-input
            [placeholder]="'chat.channel.placeholder' | t"
            [value]="draft()"
            [disabled]="!canWrite()"
            (valueChange)="draft.set($event)"
          />
          <generic-button
            type="submit"
            [variant]="editingMessage() ? 'secondary' : 'primary'"
            [disabled]="!canSend()"
          >
            {{ (editingMessage() ? 'chat.channel.saveAndResend' : 'chat.channel.send') | t }}
          </generic-button>
        </form>

        @if (appealMessage()) {
          <app-chat-message-appeal-modal
            [message]="appealMessage()!"
            [submitting]="appealSubmitting()"
            [requestError]="appealError()"
            (submitted)="submitAppeal($event)"
            (cancelled)="cancelAppeal()"
          />
        }

        <p class="thread__sr-status" role="status" aria-live="polite">
          {{ appealAnnouncement() }}
        </p>
      }
    </section>
  `,
  styles: `
    :host {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      width: 100%;
      min-height: 100%;
      padding: 0.75rem 1rem 1rem;
    }

    .thread {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      gap: 0.75rem;
      width: 100%;
      min-height: calc(100vh - 8rem);
    }

    .thread__header {
      display: grid;
      gap: 0.5rem;
    }

    .thread__title-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }

    .thread__title,
    .thread__lead {
      margin: 0;
    }

    .thread__lead {
      color: var(--tpi-text-secondary, #4b5563);
    }

    .thread__chat {
      display: block;
      max-height: 16rem;
      overflow-y: auto;
    }

    .thread__blocked-container {
      display: grid;
      gap: 0.75rem;
      padding: 1rem;
      background-color: var(--tpi-surface, #ffffff);
      border-top: 1px solid var(--tpi-border, #e5e7eb);
    }

    .thread__blocked-card {
      display: block;
    }

    .thread__blocked-notice {
      margin: 0 0 0.75rem 0;
      color: var(--tpi-text, #111827);
      font-size: 0.875rem;
      line-height: 1.25rem;
    }

    .thread__blocked-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
    }

    .thread__appeal-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .thread__editing-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.5rem 0.75rem;
      background-color: var(--tpi-surface, #f9fafb);
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: 0.375rem;
      font-size: 0.875rem;
    }

    .thread__editing-label {
      color: var(--tpi-text-secondary, #4b5563);
      font-weight: 500;
    }

    .thread__composer {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.75rem;
      align-items: end;
    }

    .thread__sr-status {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelPageComponent {
  private readonly chat = inject(ChatService);
  private readonly auth = inject(AuthService);
  private readonly channelState = inject(ChatChannelStateService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly people = inject(ChatPeopleDirectory);

  readonly channelId = input<string | undefined>(
    this.route?.snapshot.paramMap.get('channelId') ?? undefined,
  );
  readonly roomsResource = this.chat.rooms;
  readonly historyResource = this.chat.history(() => this.channelId());
  readonly accessResource = this.chat.access(() => this.channelId());
  readonly presenceResource = this.chat.presence(() => this.channelId());
  readonly draft = signal('');
  readonly editingClientMessageId = signal<string | null>(null);
  readonly appealMessage = signal<LocalChatMessage | null>(null);
  readonly appealSubmitting = signal(false);
  readonly appealError = signal('');
  readonly appealedMessageIds = signal<readonly string[]>([]);
  readonly appealAnnouncement = signal('');
  private pendingHistoryChannel: string | null = null;

  readonly authorId = computed<string | null>(() => this.auth.currentUser()?.id ?? null);
  readonly participants = computed(() =>
    (this.presenceResource.value() ?? []).map(userId => ({ userId, displayName: userId })),
  );
  readonly presenceAvailable = computed(() => this.presenceResource.error() == null);
  readonly bannerStatus = computed<ConnectionStatus>(() => {
    const status = this.channelState.connectionStatus();
    if (status === 'CONNECTED') {
      return 'CONNECTED';
    }
    if (status === 'CONNECTING' || status === 'RECONNECTING') {
      return 'CONNECTING';
    }
    return 'DISCONNECTED';
  });
  readonly blockedMessages = this.channelState.blockedMessages;

  readonly roomName = computed<string>(() => {
    const conversation = this.accessResource.value();
    if (conversation) {
      const self = this.auth.currentUser()?.id;
      const peerId = conversation.memberIds.find(id => id !== self);
      const name = peerId ? this.people.nameOf(peerId) : null;
      if (name) return name;
      if (conversation.kind === 'GROUP') return 'Sala grupal';
      return conversationKindLabel(conversation.kind);
    }
    const id = this.channelId();
    const rooms = this.roomsResource.value() ?? [];
    return rooms.find(room => room.id === id)?.name ?? 'Sala';
  });
  readonly canWrite = computed(() => this.accessResource.value()?.canWrite !== false);
  readonly isAdminSupport = computed(() => this.accessResource.value()?.kind === 'ADMIN_DIRECT');

  readonly editingMessage = computed<LocalChatMessage | null>(() => {
    const id = this.editingClientMessageId();
    if (!id) return null;
    return this.channelState.messages().find(m => m.clientMessageId === id) ?? null;
  });

  readonly chatStatus = computed<string>(() => {
    const blocked = this.channelState.blockedMessages().length;
    if (blocked > 0) {
      return `${blocked} ${this.i18n.t('chat.channel.statusBlocked')}`;
    }
    const pendingReview = this.channelState.pendingReviewCount();
    if (pendingReview > 0) {
      return this.i18n.t('chat.channel.statusPendingReview');
    }
    const pending = this.channelState.pendingCount();
    if (pending > 0) {
      return this.i18n.t('chat.channel.statusSending');
    }
    return '';
  });

  readonly chatMessages = computed<GenericChatMessage[]>(() => {
    const list = this.channelState.messages();
    return list.map(m => {
      let displayText = m.text;
      if (m.status === 'BLOCKED') {
        displayText =
          m.displayMessage ??
          'Tu mensaje no fue enviado porque incumple las normas. Si creés que fue un error, solicitá una apelación.';
      } else if (m.status === 'PENDING_REVIEW') {
        displayText = `${m.text} 🕒 (${this.i18n.t('chat.channel.statusPendingReview')})`;
      } else if (m.status === 'SENDING') {
        displayText = `${m.text} (${this.i18n.t('chat.channel.statusSending')})`;
      }
      return {
        id: m.id || m.clientMessageId,
        text: displayText,
        from: m.from,
      };
    });
  });

  readonly canSend = computed<boolean>(
    () =>
      Boolean(this.draft().trim()) &&
      Boolean(this.authorId()) &&
      Boolean(this.channelId()) &&
      this.canWrite(),
  );

  constructor() {
    effect(() => {
      const id = this.channelId();
      if (id) {
        this.channelState.initializeChannel(id);
      }
    });

    effect(() => {
      const id = this.channelId();
      const viewerId = this.authorId();
      const status = this.historyStatus();
      const page = this.historyResource.value();
      if (status === 'loading' || status === 'reloading') {
        this.pendingHistoryChannel = id ?? null;
        return;
      }
      if (status !== 'resolved' || !page || !viewerId || !id || this.pendingHistoryChannel !== id) {
        return;
      }
      this.channelState.seedDelivered(page.messages, viewerId);
    });
  }

  send(): void {
    const body = this.draft().trim();
    const authorId = this.authorId();
    const roomId = this.channelId();
    if (!body || !authorId || !roomId) {
      return;
    }

    const editingId = this.editingClientMessageId();
    if (editingId) {
      this.channelState.editMessage(editingId, body);
      this.cancelEditing();
      return;
    }

    this.channelState.sendMessage(authorId, body);
    this.draft.set('');
  }

  retry(clientMessageId: string): void {
    this.channelState.retryMessage(clientMessageId);
  }

  startEditing(msg: LocalChatMessage): void {
    this.editingClientMessageId.set(msg.clientMessageId);
    this.draft.set(msg.text);
  }

  cancelEditing(): void {
    this.editingClientMessageId.set(null);
    this.draft.set('');
  }

  discard(clientMessageId: string): void {
    if (this.editingClientMessageId() === clientMessageId) {
      this.cancelEditing();
    }
    this.channelState.discardMessage(clientMessageId);
  }

  openAppeal(message: LocalChatMessage): void {
    if (this.isAppealPending(message.id)) return;
    this.appealMessage.set(message);
    this.appealError.set('');
  }

  cancelAppeal(): void {
    if (this.appealSubmitting()) return;
    this.appealMessage.set(null);
    this.appealError.set('');
  }

  submitAppeal(payload: ChatMessageAppealPayload): void {
    this.appealSubmitting.set(true);
    this.appealError.set('');

    this.chat.submitAppeal(payload.messageId, payload.reason).subscribe({
      next: () => {
        this.markAppealPending(payload.messageId);
        const message = this.i18n.t('chat.appeal.successToast');
        this.toast.success(message);
        this.appealAnnouncement.set(message);
        this.appealMessage.set(null);
      },
      error: (error: unknown) => {
        this.appealError.set(this.appealErrorMessage(error));
        this.appealSubmitting.set(false);
      },
      complete: () => {
        this.appealSubmitting.set(false);
      },
    });
  }

  private historyStatus(): string {
    const status = this.historyResource.status;
    return typeof status === 'function' ? status() : 'idle';
  }

  private appealErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 409) {
      return this.i18n.t('chat.appeal.errorConflict');
    }
    return this.i18n.t('chat.appeal.errorGeneric');
  }

  isAppealPending(messageId: string): boolean {
    return this.appealedMessageIds().includes(messageId);
  }

  private markAppealPending(messageId: string): void {
    this.appealedMessageIds.update(ids => (ids.includes(messageId) ? ids : [...ids, messageId]));
  }
}
