import { Injectable, InjectionToken, inject, signal } from '@angular/core';

import type {
  ChatChannelStatusEvent,
  ChatQueueError,
  ChatReplyType,
  ChatStompSendPayload,
  IncomingChatMessage,
} from './chat.models';
import {
  type StompFrame,
  type StompSocket,
  chatWebSocketUrl,
  encodeStompFrame,
  parseStompFrames,
} from './chat-stomp';

/** Opens the chat WebSocket. Tests replace it. */
export type ChatWebSocketFactory = (url: string) => StompSocket;

/** Milliseconds to wait before attempt `n` (0-based), including jitter. */
export type ChatReconnectDelay = (attempt: number) => number;

export const CHAT_RECONNECT_DELAY = new InjectionToken<ChatReconnectDelay>('CHAT_RECONNECT_DELAY', {
  providedIn: 'root',
  factory: (): ChatReconnectDelay => {
    return (attempt: number): number => {
      const exponential = Math.min(15_000, 500 * 2 ** Math.min(attempt, 8));
      return exponential + Math.floor(Math.random() * 250);
    };
  },
});

export const CHAT_WEB_SOCKET_FACTORY = new InjectionToken<ChatWebSocketFactory>(
  'CHAT_WEB_SOCKET_FACTORY',
  {
    providedIn: 'root',
    factory: (): ChatWebSocketFactory => {
      return (url: string): StompSocket => new WebSocket(url) as unknown as StompSocket;
    },
  },
);

const CHANNEL_STATUS_QUEUE = '/user/queue/channel-status';
const ERRORS_QUEUE = '/user/queue/errors';
const MESSAGES_QUEUE = '/user/queue/messages';
const PLAIN_QUEUE_ERROR = /^(\d{3})(?:\s+(\S+))?(?:\s+(\S+))?\s*$/;

/**
 * STOMP session for one open channel.
 * Sends on `/app/channels/{channelId}/send` and listens for live messages,
 * channel status, and plain-text rejections.
 */
@Injectable({ providedIn: 'root' })
export class ChatConnectionService {
  private readonly createSocket = inject(CHAT_WEB_SOCKET_FACTORY);
  private readonly reconnectDelay = inject(CHAT_RECONNECT_DELAY);

  readonly connected = signal(false);
  /** `connected` after CONNECTED, `reconnecting` while a retry is pending, otherwise `offline`. */
  readonly linkState = signal<'connected' | 'reconnecting' | 'offline'>('offline');
  readonly channelStatus = signal<ChatChannelStatusEvent | null>(null);
  readonly rejection = signal<ChatQueueError | null>(null);
  readonly transportError = signal<string | null>(null);
  /** Latest chat frame from `/user/queue/messages`. Presence frames are ignored. */
  readonly incomingMessage = signal<IncomingChatMessage | null>(null);

  private socket: StompSocket | null = null;
  private activeChannelId: string | null = null;
  private topicSubscriptionId: string | null = null;
  private userQueuesSubscribed = false;
  private pendingAttempt: { channelId: string; content: string; clientMessageId: string } | null =
    null;
  private reconnectAttempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private closedByUser = false;

  /**
   * Opens the socket for `channelId`.
   * A later room keeps the socket and replaces only `/topic/channels/{channelId}`.
   */
  open(channelId: string): void {
    const switching = this.activeChannelId !== null && this.activeChannelId !== channelId;
    this.closedByUser = false;
    this.activeChannelId = channelId;
    this.transportError.set(null);
    this.rejection.set(null);
    this.incomingMessage.set(null);
    if (switching) {
      this.channelStatus.set(null);
      this.pendingAttempt = null;
    }
    if (!this.socket) {
      this.connect();
      return;
    }
    if (this.connected()) {
      this.subscribeTopic(channelId);
    }
  }

  /**
   * Publishes plain text. Returns the `client_message_id` written on the frame.
   * The same id is reused when the same text is sent again after a rejection.
   * A reply adds `parent_message_id` and `reply_type`. A new message sends neither.
   */
  send(
    channelId: string,
    content: string,
    reply?: { parentMessageId: string; replyType: ChatReplyType },
  ): string | null {
    if (!this.socket || !this.connected()) {
      this.transportError.set('El chat en vivo no está conectado.');
      return null;
    }
    this.rejection.set(null);
    this.transportError.set(null);
    const retry =
      this.pendingAttempt?.channelId === channelId && this.pendingAttempt.content === content
        ? this.pendingAttempt.clientMessageId
        : null;
    const clientMessageId = retry ?? crypto.randomUUID();
    const payload: ChatStompSendPayload = {
      content,
      client_message_id: clientMessageId,
    };
    if (reply) {
      payload.parent_message_id = reply.parentMessageId;
      payload.reply_type = reply.replyType;
    }
    this.socket.send(
      encodeStompFrame(
        'SEND',
        {
          destination: `/app/channels/${channelId}/send`,
          'content-type': 'application/json',
        },
        JSON.stringify(payload),
      ),
    );
    this.pendingAttempt = { channelId, content, clientMessageId };
    return clientMessageId;
  }

  /** Drops the pending id once the live echo of that text arrives. */
  clearPendingIfEcho(body: string): boolean {
    if (this.pendingAttempt?.content !== body) {
      return false;
    }
    this.pendingAttempt = null;
    return true;
  }

  close(): void {
    const socket = this.socket;
    this.closedByUser = true;
    this.clearRetry();
    this.stopHeartbeat();
    this.unsubscribeTopic();
    this.socket = null;
    this.activeChannelId = null;
    this.userQueuesSubscribed = false;
    this.connected.set(false);
    this.linkState.set('offline');
    if (!socket) {
      return;
    }
    try {
      socket.send(encodeStompFrame('DISCONNECT', {}));
      socket.close();
    } catch {
      socket.close();
    }
  }

  private connect(): void {
    let socket: StompSocket;
    try {
      socket = this.createSocket(chatWebSocketUrl(globalThis.location));
    } catch {
      this.transportError.set('No se pudo abrir la conexión del chat.');
      return;
    }
    this.socket = socket;
    this.linkState.set(globalThis.navigator.onLine === false ? 'offline' : 'reconnecting');
    socket.onopen = (): void => {
      socket.send(
        encodeStompFrame('CONNECT', { 'accept-version': '1.2', 'heart-beat': '10000,10000' }),
      );
    };
    socket.onmessage = (event): void => {
      this.consume(String(event.data));
    };
    socket.onerror = (): void => {
      this.transportError.set('No se pudo abrir la conexión del chat.');
      this.connected.set(false);
    };
    socket.onclose = (): void => {
      if (this.socket !== socket) {
        return;
      }
      this.stopHeartbeat();
      this.socket = null;
      this.connected.set(false);
      this.userQueuesSubscribed = false;
      if (!this.closedByUser) {
        this.scheduleReconnect();
      }
    };
  }

  private scheduleReconnect(): void {
    if (this.closedByUser || this.retryTimer) {
      return;
    }
    this.linkState.set(globalThis.navigator.onLine === false ? 'offline' : 'reconnecting');
    const wait = this.reconnectDelay(this.reconnectAttempt);
    this.reconnectAttempt += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.closedByUser) {
        this.connect();
      }
    }, wait);
  }

  private clearRetry(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  /** A newline is a STOMP heartbeat. */
  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      this.socket?.send('\n');
    }, 20_000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private consume(raw: string): void {
    for (const frame of parseStompFrames(raw)) {
      this.applyFrame(frame);
    }
  }

  private applyFrame(frame: StompFrame): void {
    if (frame.command === 'CONNECTED') {
      this.connected.set(true);
      this.linkState.set('connected');
      this.reconnectAttempt = 0;
      this.startHeartbeat();
      if (!this.userQueuesSubscribed) {
        this.subscribe(CHANNEL_STATUS_QUEUE, 'channel-status');
        this.subscribe(ERRORS_QUEUE, 'errors');
        this.subscribe(MESSAGES_QUEUE, 'messages');
        this.userQueuesSubscribed = true;
      }
      if (this.activeChannelId) {
        this.subscribeTopic(this.activeChannelId);
      }
      return;
    }
    if (frame.command === 'ERROR') {
      this.rejection.set(parseQueueErrorBody(frame.body || frame.headers['message'] || ''));
      return;
    }
    if (frame.command !== 'MESSAGE') {
      return;
    }
    const destination = frame.headers['destination'] ?? '';
    if (destination.includes('channel-status')) {
      const event = asChannelStatus(parseJson(frame.body));
      if (!event) {
        return;
      }
      if (event.channelId && event.channelId !== this.activeChannelId) {
        return;
      }
      this.channelStatus.set(event);
      return;
    }
    if (destination.includes('errors')) {
      this.rejection.set(parseQueueErrorBody(frame.body));
      return;
    }
    this.onStompMessage(frame.body);
  }

  /** Live frames carry `message_id` and `body`. Presence frames are ignored. */
  private onStompMessage(body: string): void {
    const payload = parseJson(body);
    if (typeof payload !== 'object' || payload === null) {
      return;
    }
    const message = asIncomingMessage(payload);
    if (message) {
      this.incomingMessage.set(message);
    }
  }

  private subscribe(destination: string, id: string): void {
    this.socket?.send(encodeStompFrame('SUBSCRIBE', { id, destination }));
  }

  private subscribeTopic(channelId: string): void {
    this.unsubscribeTopic();
    const id = `topic-${channelId}`;
    this.topicSubscriptionId = id;
    this.subscribe(`/topic/channels/${channelId}`, id);
  }

  private unsubscribeTopic(): void {
    if (!this.topicSubscriptionId || !this.socket) {
      this.topicSubscriptionId = null;
      return;
    }
    this.socket.send(encodeStompFrame('UNSUBSCRIBE', { id: this.topicSubscriptionId }));
    this.topicSubscriptionId = null;
  }
}

/** Reads a queue error. Plain text such as `403 ROOM_CLOSED` is never passed to `JSON.parse`. */
export function parseQueueErrorBody(body: string): ChatQueueError {
  const trimmed = body.trim();
  const plain = PLAIN_QUEUE_ERROR.exec(trimmed);
  if (plain) {
    const code = plain[2];
    const extra = plain[3];
    const retryAfterSeconds =
      code === 'RATE_LIMITED' && extra !== undefined && /^\d+$/.test(extra)
        ? Number(extra)
        : undefined;
    const parsed: ChatQueueError = { status: Number(plain[1]) };
    if (code) {
      parsed.code = code;
    }
    if (code === 'BLOCKED' && extra) {
      parsed.detail = extra;
    }
    if (retryAfterSeconds !== undefined) {
      parsed.retryAfterSeconds = retryAfterSeconds;
    }
    return parsed;
  }
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    return trimmed.length > 0 ? { detail: trimmed } : {};
  }
  try {
    return asQueueErrorObject(JSON.parse(trimmed) as unknown);
  } catch {
    return trimmed.length > 0 ? { detail: trimmed } : {};
  }
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}

function asChannelStatus(value: unknown): ChatChannelStatusEvent | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const candidate = value as {
    channel_id?: unknown;
    channelId?: unknown;
    status?: unknown;
    access?: unknown;
  };
  const channelId =
    typeof candidate.channel_id === 'string'
      ? candidate.channel_id
      : typeof candidate.channelId === 'string'
        ? candidate.channelId
        : undefined;
  if (!channelId) {
    return null;
  }
  const status =
    candidate.status === 'ACTIVE' || candidate.status === 'OPEN'
      ? 'OPEN'
      : candidate.status === 'READ_ONLY'
        ? 'READ_ONLY'
        : undefined;
  return {
    channelId,
    status,
    access:
      candidate.access === 'OPEN' || candidate.access === 'CLOSED' ? candidate.access : undefined,
  };
}

function asQueueErrorObject(value: unknown): ChatQueueError {
  if (typeof value === 'string') {
    return parseQueueErrorBody(value);
  }
  if (typeof value !== 'object' || value === null) {
    return {};
  }
  const candidate = value as { status?: unknown; detail?: unknown; code?: unknown };
  return {
    status: typeof candidate.status === 'number' ? candidate.status : undefined,
    code: typeof candidate.code === 'string' ? candidate.code : undefined,
    detail: typeof candidate.detail === 'string' ? candidate.detail : undefined,
  };
}

function asIncomingMessage(value: object): IncomingChatMessage | null {
  const candidate = value as {
    type?: unknown;
    message_id?: unknown;
    channel_id?: unknown;
    author_id?: unknown;
    body?: unknown;
  };
  if (candidate.type === 'PRESENCE') {
    return null;
  }
  if (typeof candidate.message_id !== 'string' || typeof candidate.body !== 'string') {
    return null;
  }
  if (candidate.body.length === 0) {
    return null;
  }
  return {
    messageId: candidate.message_id,
    channelId: typeof candidate.channel_id === 'string' ? candidate.channel_id : undefined,
    authorId: typeof candidate.author_id === 'string' ? candidate.author_id : undefined,
    body: candidate.body,
  };
}
