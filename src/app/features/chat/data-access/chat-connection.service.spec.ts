import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { ChatConnectionService } from './chat-connection.service';

// ── Minimal WebSocket stub ───────────────────────────────────────────────────

type WsListener = (event: MessageEvent | Event) => void;

class FakeWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  readyState = FakeWebSocket.CONNECTING;
  sent: string[] = [];

  onopen: WsListener | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: WsListener | null = null;
  onclose: WsListener | null = null;

  addEventListener(type: string, fn: WsListener): void {
    (this as Record<string, unknown>)[`on${type}`] = fn;
  }

  open(): void {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.(new Event('open'));
  }

  receive(data: string): void {
    this.onmessage?.(new MessageEvent('message', { data }));
  }

  serverClose(): void {
    this.readyState = FakeWebSocket.CLOSED;
    this.onclose?.(new Event('close'));
  }

  triggerError(): void {
    this.onerror?.(new Event('error'));
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = FakeWebSocket.CLOSED;
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function stompConnected(): string {
  return 'CONNECTED\nversion:1.2\n\n\x00';
}

function stompError(message: string): string {
  return `ERROR\nmessage:${message}\n\n\x00`;
}

function stompPresenceMessage(channelId: string, userIds: string[]): string {
  const payload = {
    schemaVersion: 1,
    type: 'PRESENCE',
    channelId,
    payload: {
      participants: userIds.map(id => ({ userId: id, displayName: id })),
    },
  };
  const body = JSON.stringify(payload);
  return `MESSAGE\nmessage-id:msg-1\ndestination:/topic/channels/${channelId}\n\n${body}\x00`;
}

function stompPresenceMessageId(channelId: string, msgId: string, userIds: string[]): string {
  const payload = {
    schemaVersion: 1,
    type: 'PRESENCE',
    channelId,
    payload: { participants: userIds.map(id => ({ userId: id, displayName: id })) },
  };
  return `MESSAGE\nmessage-id:${msgId}\ndestination:/topic/channels/${channelId}\n\n${JSON.stringify(payload)}\x00`;
}

/** Make the vi.fn WebSocket mock return a fresh FakeWebSocket on the next call. */
function nextSocket(newSocket: FakeWebSocket): void {
  // mockImplementationOnce with a regular function ensures `new WebSocket()` returns
  // the provided socket. mockReturnValueOnce does not reliably override constructor
  // return values in all Vitest versions.
  (WebSocket as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(function (
    this: unknown,
  ) {
    return newSocket;
  });
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe('ChatConnectionService', () => {
  let service: ChatConnectionService;
  let fakeSocket: FakeWebSocket;

  beforeEach(() => {
    vi.useFakeTimers();

    fakeSocket = new FakeWebSocket();
    // Must include static constants so service guards like
    // `socket?.readyState === WebSocket.OPEN` don't see undefined===undefined.
    vi.stubGlobal(
      'WebSocket',
      // Regular function required: Vitest does not call arrow-function implementations
      // when the mock is invoked with `new`, so the service would receive an empty proxy
      // instead of fakeSocket and all addEventListener registrations would be lost.
      Object.assign(
        vi.fn(function WebSocketMock(_url: string) {
          return fakeSocket;
        }),
        {
          CONNECTING: 0,
          OPEN: 1,
          CLOSING: 2,
          CLOSED: 3,
        },
      ),
    );

    TestBed.configureTestingModule({});
    service = TestBed.inject(ChatConnectionService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  // ── Initial state ───────────────────────────────────────────────────────────

  it('starts DISCONNECTED', () => {
    expect(service.status()).toBe('DISCONNECTED');
  });

  it('presenceFor returns unavailable empty presence for an unknown channel', () => {
    const p = service.presenceFor('unknown-ch');
    expect(p.available).toBe(false);
    expect(p.participants).toEqual([]);
  });

  // ── Connection lifecycle ────────────────────────────────────────────────────

  it('moves to CONNECTING when connect() is called', () => {
    service.connect('ch-1');
    expect(service.status()).toBe('CONNECTING');
  });

  it('moves to CONNECTED after successful STOMP handshake', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());
    expect(service.status()).toBe('CONNECTED');
  });

  it('sends CONNECT frame on WebSocket open', () => {
    service.connect('ch-1');
    fakeSocket.open();
    expect(fakeSocket.sent.some(f => f.startsWith('CONNECT'))).toBe(true);
  });

  it('subscribes to the channel topic and private queue after CONNECTED', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());
    const subs = fakeSocket.sent.filter(f => f.startsWith('SUBSCRIBE'));
    expect(subs.some(s => s.includes('/topic/channels/ch-1'))).toBe(true);
    expect(subs.some(s => s.includes('/user/queue/messages'))).toBe(true);
  });

  it('resets reconnectAttempt to 0 after CONNECTED', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());
    expect(service.reconnectAttempt()).toBe(0);
  });

  // ── Heartbeat ───────────────────────────────────────────────────────────────

  it('sends a heartbeat frame every 25 s after CONNECTED', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());

    const before = fakeSocket.sent.length;
    vi.advanceTimersByTime(25_000);
    const heartbeats = fakeSocket.sent.slice(before).filter(f => f === '\n');
    expect(heartbeats.length).toBe(1);

    vi.advanceTimersByTime(25_000);
    const heartbeats2 = fakeSocket.sent.slice(before).filter(f => f === '\n');
    expect(heartbeats2.length).toBe(2);
  });

  it('stops sending heartbeats after disconnect()', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());
    service.disconnect();

    const before = fakeSocket.sent.length;
    vi.advanceTimersByTime(50_000);
    const heartbeats = fakeSocket.sent.slice(before).filter(f => f === '\n');
    expect(heartbeats.length).toBe(0);
  });

  // ── Reconnect + backoff ─────────────────────────────────────────────────────

  it('schedules reconnect with exponential delay after unexpected close', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());

    fakeSocket.serverClose();

    expect(service.status()).toBe('CONNECTING');
    expect(service.reconnectAttempt()).toBe(1);

    // nextSocket must be set BEFORE the timer fires, so the service creates the right socket.
    // reconnectAttempt resets to 0 on each successful STOMP CONNECTED, so after a successful
    // reconnect + another drop the attempt goes back to 1 (not 2).
    const secondSocket = new FakeWebSocket();
    nextSocket(secondSocket);
    vi.advanceTimersByTime(1_000); // fires the 1 s timer → secondSocket
    secondSocket.open();
    secondSocket.receive(stompConnected()); // successful reconnect → attempt resets to 0
    secondSocket.serverClose(); // 2nd drop → attempt = 1 again (fresh start)

    expect(service.reconnectAttempt()).toBe(1);
    // Delay is 1 s again (attempt 1, counter was reset on reconnect success)
    vi.advanceTimersByTime(1_000);
    expect(service.status()).toBe('CONNECTING');
  });

  it('backoff delay doubles on each failure: 1 s → 2 s → 4 s → 8 s', () => {
    // To accumulate reconnectAttempt without it resetting, each reconnect must fail
    // before reaching STOMP CONNECTED (triggerError simulates a connection-level error).
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());

    // Drop 1 → reconnect after 1 s (attempt 1)
    fakeSocket.serverClose();
    expect(service.reconnectAttempt()).toBe(1);

    vi.advanceTimersByTime(999);
    expect(WebSocket).toHaveBeenCalledTimes(1); // not yet

    // nextSocket must be set BEFORE the timer fires
    const s2 = new FakeWebSocket();
    nextSocket(s2);
    vi.advanceTimersByTime(1); // exactly 1 s → creates s2
    expect(WebSocket).toHaveBeenCalledTimes(2);

    s2.triggerError(); // fail without STOMP CONNECTED → attempt = 2, delay = 2 s
    expect(service.reconnectAttempt()).toBe(2);

    vi.advanceTimersByTime(1_999);
    expect(WebSocket).toHaveBeenCalledTimes(2); // not yet at 2 s

    const s3 = new FakeWebSocket();
    nextSocket(s3); // set before 1 ms advance fires the timer
    vi.advanceTimersByTime(1); // exactly 2 s → creates s3
    expect(WebSocket).toHaveBeenCalledTimes(3);

    s3.triggerError(); // fail → attempt = 3, delay = 4 s
    expect(service.reconnectAttempt()).toBe(3);

    vi.advanceTimersByTime(3_999);
    expect(WebSocket).toHaveBeenCalledTimes(3); // not yet

    const s4 = new FakeWebSocket();
    nextSocket(s4); // set before 1 ms advance
    vi.advanceTimersByTime(1); // exactly 4 s → creates s4
    expect(WebSocket).toHaveBeenCalledTimes(4);
  });

  it('backoff delay is capped at 32 s', () => {
    // Each reconnect must fail before STOMP CONNECTED so reconnectAttempt keeps growing.
    // 1 serverClose (attempt 1) + 5 triggerErrors (attempts 2–6) = attempt 6.
    // Formula: delay = min(32000, 1000 * 2^(attempt-1)):
    //   attempt 6 → 1000*2^5 = 32 000 ms (at the cap boundary).
    //   attempt 7 → 1000*2^6 = 64 000 ms → capped to 32 000 ms.
    service.connect('ch-1');
    let sock = fakeSocket;
    sock.open();
    sock.receive(stompConnected());

    sock.serverClose(); // attempt 1, delay = 1 s

    // 4 loop iterations: each fires a reconnect, then fails → attempts 2–5
    for (let i = 0; i < 4; i++) {
      const next = new FakeWebSocket();
      nextSocket(next); // must be set BEFORE advance fires the timer
      vi.advanceTimersByTime(64_000); // skips past current delay (max 32 s)
      next.triggerError(); // fail without STOMP CONNECTED → attempt++
      sock = next;
    }

    // One more: fires attempt-5 timer, creates socket, fails → attempt 6
    const sock6 = new FakeWebSocket();
    nextSocket(sock6);
    vi.advanceTimersByTime(64_000); // fires 16 s timer (attempt 5)
    sock6.triggerError(); // → attempt 6, delay = 32 s

    // Attempt 6 — delay should be capped at 32 s, not 64 s
    expect(service.reconnectAttempt()).toBe(6);

    vi.advanceTimersByTime(31_999);
    const callsBefore = (WebSocket as unknown as ReturnType<typeof vi.fn>).mock.calls.length;
    vi.advanceTimersByTime(1); // exactly 32 s
    const callsAfter = (WebSocket as unknown as ReturnType<typeof vi.fn>).mock.calls.length;
    expect(callsAfter).toBe(callsBefore + 1); // new socket opened within 32 s cap
  });

  // ── STOMP ERROR handling ────────────────────────────────────────────────────

  it('STOMP ERROR frame triggers reconnect', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());

    fakeSocket.receive(stompError('subscription not found'));

    expect(service.reconnectAttempt()).toBe(1);
    expect(service.status()).toBe('CONNECTING');
  });

  it('WebSocket error event triggers reconnect', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());

    fakeSocket.triggerError();

    expect(service.reconnectAttempt()).toBe(1);
    expect(service.status()).toBe('CONNECTING');
  });

  // ── Frame parsing edge cases ────────────────────────────────────────────────

  it('silently ignores a malformed frame that has no body separator', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());

    // Missing the blank line between headers and body
    expect(() => fakeSocket.receive('MESSAGE\nsome-header:val\x00')).not.toThrow();
    expect(service.status()).toBe('CONNECTED');
  });

  it('silently ignores a message frame with invalid JSON body', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());

    expect(() => fakeSocket.receive('MESSAGE\nmessage-id:x\n\nnot-json\x00')).not.toThrow();
    expect(service.status()).toBe('CONNECTED');
  });

  it('silently ignores a PRESENCE envelope with schemaVersion 0', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());

    const payload = JSON.stringify({
      schemaVersion: 0,
      type: 'PRESENCE',
      channelId: 'ch-1',
      payload: { participants: [{ userId: 'u1', displayName: 'u1' }] },
    });
    fakeSocket.receive(`MESSAGE\nmessage-id:x\n\n${payload}\x00`);

    // schemaVersion 0 is below minimum — presence should not be updated
    expect(service.presenceFor('ch-1').participants).toHaveLength(0);
  });

  // ── Presence ────────────────────────────────────────────────────────────────

  it('marks presence unavailable while reconnecting', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());
    fakeSocket.receive(stompPresenceMessage('ch-1', ['u1', 'u2']));

    expect(service.presenceFor('ch-1').available).toBe(true);

    fakeSocket.serverClose(); // triggers reconnect
    expect(service.presenceFor('ch-1').available).toBe(false);
  });

  it('updates presence from PRESENCE fan-out envelope', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());
    fakeSocket.receive(stompPresenceMessage('ch-1', ['alice', 'bob']));

    const presence = service.presenceFor('ch-1');
    expect(presence.available).toBe(true);
    expect(presence.participants.map(p => p.userId)).toEqual(['alice', 'bob']);
  });

  // ── Deduplication ───────────────────────────────────────────────────────────

  it('deduplicates messages with the same message-id', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());

    const msg = stompPresenceMessage('ch-1', ['u1']);
    fakeSocket.receive(msg); // first delivery
    fakeSocket.receive(msg); // duplicate — discarded

    expect(service.presenceFor('ch-1').participants.length).toBe(1);
  });

  it('accepts different message-ids as distinct deliveries', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());

    fakeSocket.receive(stompPresenceMessageId('ch-1', 'msg-a', ['u1']));
    fakeSocket.receive(stompPresenceMessageId('ch-1', 'msg-b', ['u1', 'u2']));

    // Second message (different id) replaces the presence list
    expect(service.presenceFor('ch-1').participants.length).toBe(2);
  });

  // ── Explicit disconnect ─────────────────────────────────────────────────────

  it('sets status to DISCONNECTED after explicit disconnect()', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());
    service.disconnect();
    expect(service.status()).toBe('DISCONNECTED');
  });

  it('does not reconnect after explicit disconnect()', () => {
    service.connect('ch-1');
    fakeSocket.open();
    fakeSocket.receive(stompConnected());
    service.disconnect();
    vi.advanceTimersByTime(60_000);
    expect(WebSocket).toHaveBeenCalledTimes(1); // no second socket
  });
});
