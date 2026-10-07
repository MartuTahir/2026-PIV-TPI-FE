import { Injectable, InjectionToken, inject, signal } from '@angular/core';

import type {
  ChatChannelStatusEvent,
  ChatQueueError,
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
const PLAIN_QUEUE_ERROR = /^(\d{3})\s+(\S+)$/;

/**
 * STOMP session for one open channel.
 * Sends on `/app/channels/{channelId}/send` and listens for live messages,
 * channel status, and plain-text rejections.
 */
@Injectable({ providedIn: 'root' })
export class ChatConnectionService {
  private readonly createSocket = inject(CHAT_WEB_SOCKET_FACTORY);

  readonly connected = signal(false);
  readonly channelStatus = signal<ChatChannelStatusEvent | null>(null);
  readonly rejection = signal<ChatQueueError | null>(null);
  readonly transportError = signal<string | null>(null);
  /** Latest chat frame from `/user/queue/messages`. Presence frames are ignored. */
  readonly incomingMessage = signal<IncomingChatMessage | null>(null);

  private socket: StompSocket | null = null;
  private activeChannelId: string | null = null;

  /** Opens the socket and, once the broker answers CONNECTED, subscribes to the user queues. */
  open(channelId: string): void {
    this.close();
    this.activeChannelId = channelId;
    this.transportError.set(null);
    this.rejection.set(null);
    this.channelStatus.set(null);
    this.incomingMessage.set(null);

    let socket: StompSocket;
    try {
      socket = this.createSocket(chatWebSocketUrl(globalThis.location));
    } catch {
      this.transportError.set('No se pudo abrir la conexión del chat.');
      return;
    }
    this.socket = socket;
    socket.onopen = (): void => {
      socket.send(encodeStompFrame('CONNECT', { 'accept-version': '1.2', 'heart-beat': '0,0' }));
    };
    socket.onmessage = (event): void => {
      this.consume(String(event.data));
    };
    socket.onerror = (): void => {
      this.transportError.set('No se pudo abrir la conexión del chat.');
      this.connected.set(false);
    };
    socket.onclose = (): void => {
      this.connected.set(false);
    };
  }

  /**
   * Publishes plain text. Returns the `clientMessageId` echoed by the broker,
   * or `null` when the socket is not connected.
   */
  send(channelId: string, content: string): string | null {
    if (!this.socket || !this.connected()) {
      this.transportError.set('El chat en vivo no está conectado.');
      return null;
    }
    this.rejection.set(null);
    const clientMessageId = crypto.randomUUID();
    const payload: ChatStompSendPayload = {
      clientMessageId,
      content,
      replyType: 'DIRECT',
      parentMessageId: null,
    };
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
    return clientMessageId;
  }

  close(): void {
    const socket = this.socket;
    this.socket = null;
    this.activeChannelId = null;
    this.connected.set(false);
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

  private consume(raw: string): void {
    for (const frame of parseStompFrames(raw)) {
      this.applyFrame(frame);
    }
  }

  private applyFrame(frame: StompFrame): void {
    if (frame.command === 'CONNECTED') {
      this.connected.set(true);
      this.subscribe(CHANNEL_STATUS_QUEUE, 'channel-status');
      this.subscribe(ERRORS_QUEUE, 'errors');
      this.subscribe(MESSAGES_QUEUE, 'messages');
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

  /**
   * Chat frames arrive as JSON. `PRESENCE` is ignored.
   * `type === 'MESSAGE'`, or a payload that already carries text, becomes `incomingMessage`.
   */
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
}

/** Reads a queue error. Plain text such as `403 ROOM_CLOSED` is never passed to `JSON.parse`. */
export function parseQueueErrorBody(body: string): ChatQueueError {
  const trimmed = body.trim();
  const plain = PLAIN_QUEUE_ERROR.exec(trimmed);
  if (plain) {
    return { status: Number(plain[1]), code: plain[2] };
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
  const candidate = value as { channelId?: unknown; status?: unknown; access?: unknown };
  const status =
    candidate.status === 'ACTIVE' || candidate.status === 'OPEN'
      ? 'OPEN'
      : candidate.status === 'READ_ONLY'
        ? 'READ_ONLY'
        : undefined;
  return {
    channelId: typeof candidate.channelId === 'string' ? candidate.channelId : undefined,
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
    id?: unknown;
    clientMessageId?: unknown;
    channelId?: unknown;
    content?: unknown;
    body?: unknown;
    authorId?: unknown;
    senderId?: unknown;
  };
  if (candidate.type === 'PRESENCE') {
    return null;
  }
  if (candidate.type !== undefined && candidate.type !== 'MESSAGE') {
    return null;
  }
  const content = typeof candidate.content === 'string' ? candidate.content : undefined;
  const body = typeof candidate.body === 'string' ? candidate.body : undefined;
  if (!content && !body) {
    return null;
  }
  return {
    type: candidate.type === 'MESSAGE' ? 'MESSAGE' : undefined,
    id: typeof candidate.id === 'string' ? candidate.id : undefined,
    clientMessageId:
      typeof candidate.clientMessageId === 'string' ? candidate.clientMessageId : undefined,
    channelId: typeof candidate.channelId === 'string' ? candidate.channelId : undefined,
    content,
    body,
    authorId:
      typeof candidate.authorId === 'string'
        ? candidate.authorId
        : typeof candidate.senderId === 'string'
          ? candidate.senderId
          : undefined,
  };
}
