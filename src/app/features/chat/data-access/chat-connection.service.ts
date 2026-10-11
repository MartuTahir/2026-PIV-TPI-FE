import { Injectable, OnDestroy, signal } from '@angular/core';

import {
  ChannelPresence,
  ChatFanoutEnvelope,
  ConnectionStatus,
  PresenceParticipant,
  PresencePayload,
  StompFrame,
} from './chat-connection.models';

/** WebSocket path as seen through the Angular proxy and then the gateway. */
const WS_PATH = '/api/notifications/chat/ws';

/** STOMP heartbeat interval in ms — must match the server's 25 s setting. */
const HEARTBEAT_MS = 25_000;

/** Minimum backoff delay in ms (first reconnect attempt). */
const BACKOFF_BASE_MS = 1_000;

/** Maximum backoff delay cap in ms. */
const BACKOFF_CAP_MS = 32_000;

/** TTL after which a delivered messageId is no longer tracked (deduplication). */
const DELIVERY_TTL_MS = 60_000;

const NULL_BYTE = '\x00';

// ── STOMP framing helpers ────────────────────────────────────────────────────

function buildFrame(command: string, headers: Record<string, string>, body = ''): string {
  const headerLines = Object.entries(headers)
    .map(([k, v]) => `${k}:${v}`)
    .join('\n');
  return `${command}\n${headerLines}\n\n${body}${NULL_BYTE}`;
}

function parseFrame(raw: string): StompFrame | null {
  // STOMP heartbeat — a lone newline
  if (raw === '\n') {
    return { command: 'HEARTBEAT', headers: {}, body: '' };
  }
  const nullIdx = raw.indexOf(NULL_BYTE);
  const content = nullIdx >= 0 ? raw.slice(0, nullIdx) : raw;
  const firstBlank = content.indexOf('\n\n');
  if (firstBlank < 0) {
    return null;
  }
  const headerSection = content.slice(0, firstBlank);
  const body = content.slice(firstBlank + 2);
  const lines = headerSection.split('\n');
  const command = lines[0].trim();
  const headers: Record<string, string> = {};
  for (let i = 1; i < lines.length; i++) {
    const colon = lines[i].indexOf(':');
    if (colon > 0) {
      headers[lines[i].slice(0, colon).trim()] = lines[i].slice(colon + 1).trim();
    }
  }
  return { command, headers, body };
}

// ── ChatConnectionService ────────────────────────────────────────────────────

/**
 * Manages the single STOMP/WebSocket connection for the chat module.
 *
 * Responsibilities:
 *  - Open, reconnect (exponential backoff) and close the WebSocket.
 *  - Exchange STOMP CONNECT/CONNECTED/SUBSCRIBE/MESSAGE frames.
 *  - Send STOMP heartbeats every 25 s to keep the server session alive.
 *  - Maintain reactive signals for connection status and per-channel presence.
 *  - Deduplicate fan-out deliveries by sessionId so a message is not shown twice.
 *
 * HU3/10 T01–T05 wired this transport; T09 (this file's backoff logic) and
 * HU3/14 T09 (PresenceIndicatorComponent) both read from the exposed signals.
 *
 * The channel page does not call `connect()`. `ChatStompService` already owns
 * `/api/notifications/chat/ws`, and a second socket was rejected in review. Presence on that
 * page comes from `GET /chat/channels/{id}/presence`.
 */
@Injectable({ providedIn: 'root' })
export class ChatConnectionService implements OnDestroy {
  // ── Reactive state ─────────────────────────────────────────────────────────

  readonly status = signal<ConnectionStatus>('DISCONNECTED');

  /** Current reconnect attempt number; 0 when connected or never tried. */
  readonly reconnectAttempt = signal(0);

  private readonly presenceMap = signal<Map<string, ChannelPresence>>(new Map());

  // ── Private state ──────────────────────────────────────────────────────────

  private socket: WebSocket | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private subscriptions = new Map<string, string>(); // destination → sub-id
  private subscriptionCounter = 0;
  private activeChannelId: string | null = null;
  private destroyed = false;

  /** messageId → expiry ts; guards against duplicate fan-out delivery. */
  private readonly delivered = new Map<string, number>();

  // ── Public API ─────────────────────────────────────────────────────────────

  /** Join a channel: open the connection if needed, then subscribe to it. */
  connect(channelId: string): void {
    this.activeChannelId = channelId;
    this.openSocket();
  }

  /** Leave a channel and close the underlying connection. */
  disconnect(): void {
    this.activeChannelId = null;
    this.cleanUp(/* tryReconnect */ false);
  }

  /** Snapshot of the presence for a given channel. */
  presenceFor(channelId: string): ChannelPresence {
    return this.presenceMap().get(channelId) ?? { available: false, participants: [] };
  }

  /** Called by the heartbeat interceptor (HU3/10 T04) to renew server-side TTL. */
  sendHeartbeat(): void {
    this.send('\n');
  }

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  ngOnDestroy(): void {
    this.destroyed = true;
    this.cleanUp(false);
  }

  // ── WebSocket management ───────────────────────────────────────────────────

  private openSocket(): void {
    if (
      this.socket?.readyState === WebSocket.OPEN ||
      this.socket?.readyState === WebSocket.CONNECTING
    ) {
      return;
    }
    this.status.set('CONNECTING');

    const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${protocol}://${location.host}${WS_PATH}`;

    try {
      this.socket = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.socket.addEventListener('open', () => this.onOpen());
    this.socket.addEventListener('message', e => this.onMessage(e));
    this.socket.addEventListener('error', () => this.onError());
    this.socket.addEventListener('close', () => this.onClose());
  }

  private onOpen(): void {
    const connectFrame = buildFrame('CONNECT', {
      'accept-version': '1.2',
      'heart-beat': `${HEARTBEAT_MS},${HEARTBEAT_MS}`,
    });
    this.send(connectFrame);
  }

  private onMessage(event: MessageEvent): void {
    const frame = parseFrame(event.data as string);
    if (!frame) {
      return;
    }

    switch (frame.command) {
      case 'CONNECTED':
        this.onConnected();
        break;
      case 'MESSAGE':
        this.onStompMessage(frame);
        break;
      case 'ERROR':
        this.onStompError(frame);
        break;
      case 'HEARTBEAT':
        break;
    }
  }

  private onConnected(): void {
    this.status.set('CONNECTED');
    this.reconnectAttempt.set(0);
    this.startHeartbeat();
    if (this.activeChannelId) {
      this.subscribeToChannel(this.activeChannelId);
    }
  }

  private onError(): void {
    this.cleanUp(/* tryReconnect */ !this.destroyed && this.activeChannelId !== null);
  }

  private onClose(): void {
    if (this.status() === 'CONNECTED') {
      // Unexpected drop; reconnect unless we closed intentionally.
      if (!this.destroyed && this.activeChannelId !== null) {
        this.scheduleReconnect();
      } else {
        this.status.set('DISCONNECTED');
      }
    }
  }

  private onStompMessage(frame: StompFrame): void {
    const msgId = frame.headers['message-id'];
    if (msgId) {
      const now = Date.now();
      if (this.delivered.has(msgId)) {
        return; // duplicate — discard silently
      }
      this.delivered.set(msgId, now + DELIVERY_TTL_MS);
      this.pruneDelivered(now);
    }

    if (!frame.body) {
      return;
    }

    let envelope: ChatFanoutEnvelope | null = null;
    try {
      envelope = JSON.parse(frame.body) as ChatFanoutEnvelope;
    } catch {
      return;
    }

    if (envelope.type === 'PRESENCE' && envelope.schemaVersion >= 1) {
      const payload = envelope.payload as PresencePayload;
      this.updatePresence(envelope.channelId, payload.participants ?? []);
    }
  }

  private onStompError(frame: StompFrame): void {
    // Log the error through the channel; close and reconnect.
    void frame; // consumed for side-effects only (no console.log per AGENTS.md)
    this.cleanUp(/* tryReconnect */ !this.destroyed && this.activeChannelId !== null);
  }

  // ── STOMP subscription ─────────────────────────────────────────────────────

  private subscribeToChannel(channelId: string): void {
    const fanoutDest = `/topic/channels/${channelId}`;
    if (this.subscriptions.has(fanoutDest)) {
      return;
    }
    const subId = `sub-${this.subscriptionCounter++}`;
    this.subscriptions.set(fanoutDest, subId);
    this.send(buildFrame('SUBSCRIBE', { id: subId, destination: fanoutDest }));

    const privateDest = '/user/queue/messages';
    if (!this.subscriptions.has(privateDest)) {
      const privateSubId = `sub-${this.subscriptionCounter++}`;
      this.subscriptions.set(privateDest, privateSubId);
      this.send(buildFrame('SUBSCRIBE', { id: privateSubId, destination: privateDest }));
    }

    // Initialise presence as available so the indicator renders immediately
    // with an empty list rather than staying hidden.
    const current = this.presenceMap();
    if (!current.has(channelId)) {
      const next = new Map(current);
      next.set(channelId, { available: true, participants: [] });
      this.presenceMap.set(next);
    }
  }

  // ── Presence ───────────────────────────────────────────────────────────────

  private updatePresence(channelId: string, participants: PresenceParticipant[]): void {
    const next = new Map(this.presenceMap());
    next.set(channelId, { available: true, participants });
    this.presenceMap.set(next);
  }

  private markPresenceUnavailable(): void {
    const next = new Map(this.presenceMap());
    for (const [channelId, entry] of next) {
      next.set(channelId, { ...entry, available: false });
    }
    this.presenceMap.set(next);
  }

  // ── Heartbeat ──────────────────────────────────────────────────────────────

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => this.send('\n'), HEARTBEAT_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  // ── Reconnect with exponential backoff ────────────────────────────────────

  private scheduleReconnect(): void {
    const attempt = this.reconnectAttempt() + 1;
    this.reconnectAttempt.set(attempt);
    this.status.set('CONNECTING');
    this.markPresenceUnavailable();

    const delay = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * Math.pow(2, attempt - 1));
    this.reconnectTimer = setTimeout(() => {
      if (!this.destroyed && this.activeChannelId !== null) {
        this.openSocket();
      }
    }, delay);
  }

  private stopReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  // ── Clean-up ───────────────────────────────────────────────────────────────

  private cleanUp(tryReconnect: boolean): void {
    this.stopHeartbeat();
    this.stopReconnectTimer();
    this.subscriptions.clear();

    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onmessage = null;
      this.socket.onerror = null;
      this.socket.onclose = null;
      if (
        this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING
      ) {
        this.socket.close();
      }
      this.socket = null;
    }

    if (tryReconnect) {
      this.scheduleReconnect();
    } else {
      this.status.set('DISCONNECTED');
      this.reconnectAttempt.set(0);
      this.markPresenceUnavailable();
    }
  }

  // ── Utilities ──────────────────────────────────────────────────────────────

  private send(data: string): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(data);
    }
  }

  private pruneDelivered(now: number): void {
    for (const [id, expiry] of this.delivered) {
      if (expiry < now) {
        this.delivered.delete(id);
      }
    }
  }
}
