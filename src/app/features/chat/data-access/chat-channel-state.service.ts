import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { AGENT_ROLE, agentReason } from '../../../shared/agent/agent.models';
import {
  AgentNotice,
  AgentPendingFeedback,
  AgentUnavailableFeedback,
  ChannelMessage,
  ChatLiveMessage,
  LocalChatMessage,
  MessageBlockedFeedback,
  SendStompChatMessagePayload,
} from './chat.models';
import { referenceTo } from './chat-reply.logic';
import { ChatMessageModeratedEvent } from './chat-reports.models';
import { ChatSoundService } from './chat-sound.service';
import { ChatStompService } from './chat-stomp.service';

/** How long the screen waits for the agent before it says it took too long. */
export const AGENT_WAIT_MS = 120_000;

/** Identifier the server gives a stored message; a local one cannot be answered yet. */
const SERVER_MESSAGE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Private destination for moderation feedback guaranteed by Spring Security STOMP resolver. */
export const CHAT_FEEDBACK_DESTINATION = '/user/queue/chat-feedback';

/** Frame fields of a send that answers a message; none for a plain one. */
function replyFields(
  message: LocalChatMessage,
): Pick<SendStompChatMessagePayload, 'parentMessageId' | 'replyType'> {
  return message.replyTo ? { parentMessageId: message.replyTo.messageId, replyType: 'QUOTE' } : {};
}

/**
 * State manager for chat room channels implementing HU 4/4 and RF-CHT-12.
 *
 * Coordinates:
 * 1. Optimistic message publishing with unique `clientMessageId` tracking.
 * 2. Subscription to private STOMP queue `/user/queue/chat-feedback`.
 * 3. Immutable status correlation when blocked feedback arrives with `deliveryStatus: "BLOCKED"`.
 * 4. Recovery actions for authors: retry with new correlation UUID, edit and resend, or discard.
 */
@Injectable({ providedIn: 'root' })
export class ChatChannelStateService {
  private readonly stomp = inject(ChatStompService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sound = inject(ChatSoundService, { optional: true });

  /** Active channel/room identifier currently loaded in the session. */
  readonly currentChannelId = signal<string | null>(null);

  /** List of local chat messages including optimistic, delivered, and blocked items. */
  readonly messages = signal<readonly LocalChatMessage[]>([]);

  /** Message the next send answers (HU3/22), by its identifier; null when the next one is plain. */
  private readonly replyToId = signal<string | null>(null);

  /** Message the next send answers, while it is still in the channel. */
  readonly replyTarget = computed<LocalChatMessage | null>(() => {
    const id = this.replyToId();
    return id === null ? null : (this.messages().find(message => message.id === id) ?? null);
  });

  /** Notice holding the latest blocked feedback event for user-facing alert banners. */
  readonly latestBlockedFeedback = signal<MessageBlockedFeedback | null>(null);

  /** Messages of the viewer the course @agente is still answering. */
  readonly agentWaiting = signal<ReadonlySet<string>>(new Set());

  /** Why the agent did not answer the last mention of the viewer, until it is dismissed. */
  readonly agentNotice = signal<AgentNotice | null>(null);

  /** Connection status mirrored from the STOMP protocol service. */
  readonly connectionStatus = this.stomp.status;

  /** Set of message ids the viewer reported in the current channel session. */
  readonly reportedMessageIds = signal<ReadonlySet<string>>(new Set());
  /** Reports the moderation let stand. The message keeps a reviewed mark and cannot be reported again. */
  readonly clearedReportIds = signal<ReadonlySet<string>>(new Set());

  /** Computed flag indicating whether any messages in this channel are currently blocked. */
  readonly hasBlockedMessages = computed(() =>
    this.messages().some(msg => msg.status === 'BLOCKED'),
  );

  /** Filtered list containing only the blocked messages in the current view. */
  readonly blockedMessages = computed(() =>
    this.messages().filter(msg => msg.status === 'BLOCKED'),
  );

  /** Count of messages currently in flight (`SENDING`). */
  readonly pendingCount = computed(
    () => this.messages().filter(msg => msg.status === 'SENDING').length,
  );

  /** Count of messages currently held under asynchronous moderation review (`PENDING_REVIEW`). */
  readonly pendingReviewCount = computed(
    () => this.messages().filter(msg => msg.status === 'PENDING_REVIEW').length,
  );

  /** Internal RxJS subscription to the private `/user/queue/chat-feedback` queue. */
  private feedbackSubscription: Subscription | null = null;
  /** Internal subscription to the public channel broadcast. */
  private channelSubscription: Subscription | null = null;
  /** Expiry of each message the agent is answering, so the "thinking" line never stays forever. */
  private readonly agentTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.teardownSubscriptions();
      this.clearWaiting();
    });
  }

  /**
   * Initializes the state for a specific channel ID, subscribes to the private
   * feedback queue and public messages, and sets up STOMP transport.
   *
   * @param channelId Target room/channel identifier.
   */
  initializeChannel(channelId: string): void {
    if (this.currentChannelId() === channelId && this.feedbackSubscription) {
      return;
    }

    this.teardownSubscriptions();
    this.currentChannelId.set(channelId);
    this.messages.set([]);
    this.latestBlockedFeedback.set(null);
    this.replyToId.set(null);
    this.reportedMessageIds.set(new Set());
    this.clearedReportIds.set(new Set());
    this.clearWaiting();
    this.agentNotice.set(null);

    // Ensure STOMP is connected
    this.stomp.connect();

    // 1. Subscribe to private feedback queue (/user/queue/chat-feedback)
    this.feedbackSubscription = this.stomp
      .subscribe<MessageBlockedFeedback | AgentPendingFeedback | AgentUnavailableFeedback>(
        CHAT_FEEDBACK_DESTINATION,
      )
      .subscribe({
        next: feedback => {
          this.handleFeedback(feedback);
        },
      });

    const channelTopic = `/topic/channels/${channelId}`;
    this.channelSubscription = this.stomp
      .subscribe<ChatLiveMessage | ChatMessageModeratedEvent>(channelTopic)
      .subscribe({
        next: broadcast => {
          this.handlePublicBroadcast(broadcast);
        },
      });
  }

  /**
   * Stops listening to a channel when the person is no longer looking at it.
   *
   * Listening is what the server reads as "this person has the chat open": it does not announce
   * the messages of that channel to them and counts them as already read. The service lives as
   * long as the app, so a conversation that closed without leaving would keep both going.
   * Leaving a channel that is not the current one does nothing, so a view that is torn down after
   * the next one opened cannot cut it off.
   *
   * @param channelId Channel the view was showing.
   */
  leaveChannel(channelId: string): void {
    if (this.currentChannelId() !== channelId) {
      return;
    }
    this.teardownSubscriptions();
    this.currentChannelId.set(null);
    this.messages.set([]);
    this.latestBlockedFeedback.set(null);
    this.replyToId.set(null);
    this.reportedMessageIds.set(new Set());
    this.clearedReportIds.set(new Set());
    this.clearWaiting();
    this.agentNotice.set(null);
  }

  /**
   * Empties the local thread of the channel on screen, without touching the live subscriptions.
   * The server already hides the history for this person; dropping the local lines first keeps
   * {@link seedDelivered} from merging them back when the history is fetched again.
   */
  clearLocalMessages(): void {
    this.messages.set([]);
    this.latestBlockedFeedback.set(null);
    this.replyToId.set(null);
    this.clearWaiting();
    this.agentNotice.set(null);
  }

  /**
   * Makes the next send an answer to a message. Only a delivered message the server has stored can be
   * answered: the backend refuses a parent it does not know.
   *
   * @param messageId Identifier of the message to answer.
   */
  startReply(messageId: string): void {
    const target = this.messages().find(message => message.id === messageId);
    if (target?.status === 'DELIVERED' && SERVER_MESSAGE_ID.test(target.id)) {
      this.replyToId.set(target.id);
    }
  }

  /** Leaves the next send as a plain message. */
  cancelReply(): void {
    this.replyToId.set(null);
  }

  /**
   * Sends a message with optimistic delivery tracking.
   * Generates a new `clientMessageId` (UUIDv4) and publishes to `/app/channels/{channelId}/send`.
   *
   * @param authorId Current authenticated user UUID.
   * @param text Message body string.
   * @param mentions People the message mentions (HU3/16); left out of the frame when empty.
   * @returns The generated `clientMessageId` used for correlation.
   */
  sendMessage(authorId: string, text: string, mentions: readonly string[] = []): string {
    const channelId = this.currentChannelId();
    if (!channelId) {
      throw new Error('Cannot send message: No active channel initialized.');
    }

    const trimmed = text.trim();
    if (!trimmed) {
      throw new Error('Cannot send empty message.');
    }

    const clientMessageId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const parent = this.replyTarget();
    const replyTo = parent ? referenceTo(parent) : null;

    const optimisticMessage: LocalChatMessage = {
      id: clientMessageId,
      clientMessageId,
      channelId,
      authorId,
      text: trimmed,
      status: 'SENDING',
      from: 'me',
      createdAt: nowIso,
      ...(mentions.length > 0 ? { mentions } : {}),
      ...(replyTo ? { replyTo } : {}),
    };

    // Append optimistic message to local state
    this.messages.update(current => [...current, optimisticMessage]);

    const payload: SendStompChatMessagePayload = {
      content: trimmed,
      clientMessageId,
      ...(mentions.length > 0 ? { mentions } : {}),
      ...(replyTo ? { parentMessageId: replyTo.messageId, replyType: 'QUOTE' as const } : {}),
    };

    this.stomp.send(`/app/channels/${channelId}/send`, payload);
    // One message answers one message: the next send is plain again.
    this.replyToId.set(null);

    return clientMessageId;
  }

  /**
   * Places the newest-first history page ahead of lines that are still local.
   * Lines already present keep the optimistic copy when it is not delivered yet.
   */
  seedDelivered(items: readonly ChannelMessage[], viewerId: string): void {
    const channelId = this.currentChannelId() ?? '';
    const historical = [...items]
      .reverse()
      .map(item => this.toDelivered(item, channelId, viewerId));
    const historicalIds = new Set(historical.map(item => item.id));

    this.messages.update(current => {
      const extras = current.filter(
        message => message.status !== 'DELIVERED' && !historicalIds.has(message.id),
      );
      return [...historical, ...extras];
    });
  }

  /**
   * Dispatches the private feedback: the agent is answering a mention of the viewer, will not
   * answer it, or a message of the viewer was blocked.
   */
  handleFeedback(
    feedback: MessageBlockedFeedback | AgentPendingFeedback | AgentUnavailableFeedback,
  ): void {
    if (!feedback) {
      return;
    }
    if (
      'eventType' in feedback &&
      feedback.channelId &&
      feedback.channelId !== this.currentChannelId()
    ) {
      // The queue carries the agent states of every channel of the viewer: only this one's count.
      return;
    }
    if ('eventType' in feedback && feedback.eventType === 'AGENT_PENDING') {
      if (feedback.messageId) {
        this.startWaiting(feedback.messageId);
        this.agentNotice.set(null);
      }
      return;
    }
    if ('eventType' in feedback && feedback.eventType === 'AGENT_UNAVAILABLE') {
      // The queue is the viewer's: without a known message, every wait of the viewer is over.
      this.stopWaitingFor(feedback.messageId);
      this.agentNotice.set({
        reason: agentReason(feedback.reason),
        retryAfterSeconds: feedback.retryAfterSeconds ?? null,
      });
      return;
    }
    this.handleBlockedFeedback(feedback);
  }

  /** The viewer closed the notice about the agent. */
  dismissAgentNotice(): void {
    this.agentNotice.set(null);
  }

  /**
   * Correlates blocked feedback with the optimistic line by `clientMessageId`,
   * then by `messageId`.
   *
   * @returns `true` when a local line was updated.
   */
  handleBlockedFeedback(feedback: MessageBlockedFeedback): boolean {
    if (feedback?.deliveryStatus !== 'BLOCKED') {
      return false;
    }

    const correlationId = feedback.clientMessageId ?? feedback.messageId;
    if (!correlationId) {
      return false;
    }

    let updated = false;

    this.messages.update(list =>
      list.map(msg => {
        if (msg.clientMessageId === correlationId || msg.id === correlationId) {
          updated = true;
          return {
            ...msg,
            id: feedback.messageId,
            status: 'BLOCKED',
            moderationStatus: 'BLOCKED',
            isPendingLocal: false,
            displayMessage: feedback.displayMessage,
            blockedAt: feedback.timestamp,
          };
        }
        return msg;
      }),
    );

    if (updated) {
      this.latestBlockedFeedback.set(feedback);
    }

    return updated;
  }

  /**
   * Marks a message as held under asynchronous moderation review (F1).
   *
   * @param correlationId clientMessageId or server messageId.
   */
  markPendingReview(correlationId: string): boolean {
    let updated = false;
    this.messages.update(list =>
      list.map(msg => {
        if (
          (msg.clientMessageId === correlationId || msg.id === correlationId) &&
          msg.status === 'SENDING'
        ) {
          updated = true;
          return {
            ...msg,
            status: 'PENDING_REVIEW',
            moderationStatus: 'PENDING_REVIEW',
            isPendingLocal: true,
          };
        }
        return msg;
      }),
    );
    return updated;
  }

  /**
   * Retries delivery of a blocked or failed message.
   * Generates a NEW `clientMessageId` (UUIDv4), resets status to `'SENDING'`,
   * and dispatches a new STOMP frame.
   *
   * @param clientMessageId The original correlation ID of the message to retry.
   * @returns The newly assigned correlation UUID, or `null` if the message was not found.
   */
  retryMessage(clientMessageId: string): string | null {
    const target = this.messages().find(m => m.clientMessageId === clientMessageId);
    if (!target) {
      return null;
    }

    const newCorrelationId = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    this.messages.update(list =>
      list.map(msg => {
        if (msg.clientMessageId === clientMessageId) {
          return {
            ...msg,
            id: newCorrelationId,
            clientMessageId: newCorrelationId,
            status: 'SENDING',
            createdAt: nowIso,
            displayMessage: undefined,
            blockedAt: undefined,
            errorMessage: undefined,
          };
        }
        return msg;
      }),
    );

    this.stomp.send(`/app/channels/${target.channelId}/send`, {
      content: target.text,
      clientMessageId: newCorrelationId,
      ...(target.mentions?.length ? { mentions: target.mentions } : {}),
      ...replyFields(target),
    });

    return newCorrelationId;
  }

  /**
   * Edits the body of a previously blocked message and attempts resubmission.
   * Generates a new correlation UUID to prevent collisions with prior moderation records.
   *
   * @param clientMessageId Correlation ID of the message being edited.
   * @param newText Revised message text content.
   * @returns The new correlation UUID, or `null` if not found.
   */
  editMessage(clientMessageId: string, newText: string): string | null {
    const target = this.messages().find(m => m.clientMessageId === clientMessageId);
    if (!target) {
      return null;
    }

    const trimmed = newText.trim();
    if (!trimmed) {
      return null;
    }

    const newCorrelationId = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    this.messages.update(list =>
      list.map(msg => {
        if (msg.clientMessageId === clientMessageId) {
          return {
            ...msg,
            id: newCorrelationId,
            clientMessageId: newCorrelationId,
            text: trimmed,
            status: 'SENDING',
            createdAt: nowIso,
            displayMessage: undefined,
            blockedAt: undefined,
            errorMessage: undefined,
          };
        }
        return msg;
      }),
    );

    // The new text may no longer name the people the first one mentioned, so it mentions nobody.
    this.stomp.send(`/app/channels/${target.channelId}/send`, {
      content: trimmed,
      clientMessageId: newCorrelationId,
      ...replyFields(target),
    });

    return newCorrelationId;
  }

  /**
   * Permanently discards a blocked or failed message from the local thread.
   *
   * @param clientMessageId Correlation ID of the message to remove.
   */
  discardMessage(clientMessageId: string): void {
    this.messages.update(list => list.filter(m => m.clientMessageId !== clientMessageId));

    if (this.latestBlockedFeedback()?.clientMessageId === clientMessageId) {
      this.latestBlockedFeedback.set(null);
    }
  }

  /**
   * Clears the active top-level blocked notice banner.
   */
  clearBlockedNotice(): void {
    this.latestBlockedFeedback.set(null);
  }

  /** Records a message the viewer reported, so the view can show the review state. */
  markReported(messageId: string): void {
    this.reportedMessageIds.update(set => new Set([...set, messageId]));
  }

  /** The report was turned down: the message stands, with a reviewed mark, and cannot be reported again. */
  markReportCleared(messageId: string): void {
    this.markReported(messageId);
    this.clearedReportIds.update(set => new Set([...set, messageId]));
  }

  /** The report was accepted: the message is blocked for breaking the conduct rules. */
  markReportDenied(messageId: string): void {
    this.markReported(messageId);
    this.messages.update(list =>
      list.map(message => {
        const id = message.id || message.clientMessageId;
        if (id !== messageId) {
          return message;
        }
        return { ...message, status: 'BLOCKED', moderationStatus: 'BLOCKED' };
      }),
    );
  }

  /**
   * Marks a pending message as successfully delivered.
   * Typically called when public broadcast or confirmation receipt arrives.
   *
   * @param clientMessageId The message correlation identifier.
   */
  markDelivered(clientMessageId: string): void {
    this.messages.update(list =>
      list.map(msg => {
        if (msg.clientMessageId === clientMessageId && msg.status === 'SENDING') {
          return { ...msg, status: 'DELIVERED' };
        }
        return msg;
      }),
    );
  }

  /**
   * Internal dispatcher for incoming public broadcast messages and moderation events from the channel topic.
   */
  handlePublicBroadcast(payload: ChatLiveMessage | ChatMessageModeratedEvent): void {
    if (!payload) {
      return;
    }

    if ('eventType' in payload && payload.eventType === 'MESSAGE_MODERATED') {
      this.handleMessageModeratedEvent(payload);
      return;
    }

    this.handlePublicMessageBroadcast(payload as ChatLiveMessage);
  }

  /**
   * Updates state when a real-time moderation event arrives from /topic/channels/{channelId}.
   */
  handleMessageModeratedEvent(event: ChatMessageModeratedEvent | null | undefined): boolean {
    if (!event?.messageId) {
      return false;
    }

    const currentList = this.messages();
    const exists = currentList.some(
      msg => msg.id === event.messageId || msg.clientMessageId === event.messageId,
    );
    if (!exists) {
      return false;
    }

    this.messages.update(list =>
      list.map(msg => {
        if (msg.id === event.messageId || msg.clientMessageId === event.messageId) {
          return {
            ...msg,
            status: 'BLOCKED',
            moderationStatus: 'BLOCKED',
            displayMessage: event.displayMessage,
            blockedAt: event.timestamp,
          };
        }
        return msg;
      }),
    );
    return true;
  }

  /**
   * Internal handler for incoming public broadcast messages from the channel topic.
   */
  private handlePublicMessageBroadcast(broadcast: ChatLiveMessage): void {
    if (!broadcast?.messageId) {
      return;
    }

    const pending = this.messages().find(
      message =>
        (message.status === 'SENDING' || message.status === 'PENDING_REVIEW') &&
        message.authorId === broadcast.authorId &&
        message.text === broadcast.body,
    );
    if (pending) {
      this.messages.update(list =>
        list.map(message =>
          message.clientMessageId === pending.clientMessageId
            ? {
                ...message,
                id: broadcast.messageId,
                status: 'DELIVERED',
                moderationStatus: 'ALLOWED',
                isPendingLocal: false,
                ...(broadcast.replyTo ? { replyTo: broadcast.replyTo } : {}),
              }
            : message,
        ),
      );
      return;
    }

    const existing = this.messages().find(message => message.id === broadcast.messageId);
    if (existing) {
      if (existing.status !== 'BLOCKED' && existing.moderationStatus !== 'BLOCKED') {
        return;
      }
      // A blocked message is published only when the server releases its text for the
      // same author. Without that text, or from someone else, the block stays.
      const text = broadcast.body?.trim() ? broadcast.body : null;
      const sameAuthor = !existing.authorId || existing.authorId === broadcast.authorId;
      if (!text || !sameAuthor) {
        return;
      }
      this.messages.update(list =>
        list.map(message =>
          message.id === broadcast.messageId
            ? {
                ...message,
                text,
                status: 'DELIVERED',
                moderationStatus: 'ALLOWED',
              }
            : message,
        ),
      );
      if (this.reportedMessageIds().has(broadcast.messageId)) {
        this.markReportCleared(broadcast.messageId);
      }
      return;
    }

    const channelId = broadcast.channelId ? broadcast.channelId : (this.currentChannelId() ?? '');
    const agent = broadcast.authorType === 'AGENT' || broadcast.authorRole === AGENT_ROLE;
    if (agent) {
      // The agent also answers others in the channel: only an answer to my message, or one that
      // names no message, ends my wait.
      const answered = broadcast.replyTo?.messageId;
      if (!answered) {
        this.clearWaiting();
      } else if (this.agentWaiting().has(answered)) {
        this.stopWaiting(answered);
      }
    }
    const incomingMessage: LocalChatMessage = {
      id: broadcast.messageId,
      clientMessageId: broadcast.messageId,
      channelId,
      authorId: broadcast.authorId,
      text: broadcast.body,
      status: 'DELIVERED',
      from: 'them',
      createdAt: broadcast.createdAt,
      ...(broadcast.mentions?.length ? { mentions: broadcast.mentions } : {}),
      ...(broadcast.replyTo ? { replyTo: broadcast.replyTo } : {}),
      ...(agent ? { agent: true, citations: broadcast.citations ?? [] } : {}),
    };

    this.messages.update(list => [...list, incomingMessage]);
    this.sound?.onIncomingMessage(channelId, broadcast.authorId, broadcast.messageId);
  }

  private toDelivered(item: ChannelMessage, channelId: string, viewerId: string): LocalChatMessage {
    return {
      id: item.id,
      clientMessageId: item.id,
      channelId,
      authorId: item.authorId,
      text: item.content,
      status: 'DELIVERED',
      from: item.authorId === viewerId ? 'me' : 'them',
      createdAt: item.createdAt,
      ...(item.mentions?.length ? { mentions: item.mentions } : {}),
      ...(item.replyTo ? { replyTo: item.replyTo } : {}),
      ...(item.authorType === 'AGENT' || item.authorRole === AGENT_ROLE
        ? { agent: true, citations: item.citations ?? [] }
        : {}),
    };
  }

  /** The agent gave up on a message of the viewer, or on every one when it names none it knows. */
  private stopWaitingFor(messageId: string | undefined): void {
    if (messageId && this.agentWaiting().has(messageId)) {
      this.stopWaiting(messageId);
    } else {
      this.clearWaiting();
    }
  }

  /** Waits for the agent on a message, until it answers, gives up or {@link AGENT_WAIT_MS} pass. */
  private startWaiting(messageId: string): void {
    clearTimeout(this.agentTimers.get(messageId));
    this.agentTimers.set(
      messageId,
      setTimeout(() => {
        this.stopWaiting(messageId);
        this.agentNotice.set({ reason: 'TIMEOUT', retryAfterSeconds: null });
      }, AGENT_WAIT_MS),
    );
    this.agentWaiting.update(waiting => new Set([...waiting, messageId]));
  }

  private stopWaiting(messageId: string): void {
    clearTimeout(this.agentTimers.get(messageId));
    this.agentTimers.delete(messageId);
    this.agentWaiting.update(waiting => new Set([...waiting].filter(id => id !== messageId)));
  }

  private clearWaiting(): void {
    this.agentTimers.forEach(timer => clearTimeout(timer));
    this.agentTimers.clear();
    if (this.agentWaiting().size > 0) {
      this.agentWaiting.set(new Set());
    }
  }

  /**
   * Tears down active topic and feedback subscriptions.
   */
  private teardownSubscriptions(): void {
    if (this.feedbackSubscription) {
      this.feedbackSubscription.unsubscribe();
      this.feedbackSubscription = null;
    }

    if (this.channelSubscription) {
      this.channelSubscription.unsubscribe();
      this.channelSubscription = null;
    }
  }
}
