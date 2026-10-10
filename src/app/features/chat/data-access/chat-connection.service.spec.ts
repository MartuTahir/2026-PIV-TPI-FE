import { TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import {
  CHAT_RECONNECT_DELAY,
  CHAT_WEB_SOCKET_FACTORY,
  ChatConnectionService,
  parseQueueErrorBody,
} from './chat-connection.service';
import { encodeStompFrame, parseStompFrames, type StompSocket } from './chat-stomp';

class FakeSocket implements StompSocket {
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.onclose?.();
  }
}

describe('ChatConnectionService', () => {
  let socket: FakeSocket;

  function connect(service: ChatConnectionService): void {
    service.open('channel-1');
    socket.onopen?.();
    socket.onmessage?.({ data: encodeStompFrame('CONNECTED', { version: '1.2' }) });
  }

  afterEach(() => {
    TestBed.inject(ChatConnectionService).close();
  });

  beforeEach(() => {
    socket = new FakeSocket();
    TestBed.configureTestingModule({
      providers: [
        { provide: CHAT_WEB_SOCKET_FACTORY, useValue: (): FakeSocket => socket },
        { provide: CHAT_RECONNECT_DELAY, useValue: (): number => 400 },
      ],
    });
  });

  it('subscribes to messages, channel status, and errors', () => {
    const service = TestBed.inject(ChatConnectionService);
    connect(service);

    expect(socket.sent.some(frame => frame.includes('destination:/user/queue/messages'))).toBe(
      true,
    );
    expect(
      socket.sent.some(frame => frame.includes('destination:/user/queue/channel-status')),
    ).toBe(true);
    expect(socket.sent.some(frame => frame.includes('destination:/user/queue/errors'))).toBe(true);
  });

  it('stores a MESSAGE frame and ignores PRESENCE', () => {
    const service = TestBed.inject(ChatConnectionService);
    connect(service);
    socket.onmessage?.({
      data: encodeStompFrame(
        'MESSAGE',
        { destination: '/user/queue/messages' },
        JSON.stringify({ type: 'PRESENCE', content: 'online' }),
      ),
    });

    expect(service.incomingMessage()).toBeNull();

    socket.onmessage?.({
      data: encodeStompFrame(
        'MESSAGE',
        { destination: '/user/queue/messages' },
        JSON.stringify({
          message_id: 'msg-1',
          channel_id: 'channel-1',
          author_id: 'user-2',
          body: 'hola',
          created_at: '2026-10-08T00:00:00Z',
        }),
      ),
    });

    expect(service.incomingMessage()).toEqual({
      messageId: 'msg-1',
      channelId: 'channel-1',
      authorId: 'user-2',
      body: 'hola',
    });
  });

  it('reads a plain-text queue error without JSON.parse', () => {
    const service = TestBed.inject(ChatConnectionService);
    connect(service);
    socket.onmessage?.({
      data: encodeStompFrame('MESSAGE', { destination: '/user/queue/errors' }, '403 ROOM_CLOSED'),
    });

    expect(service.rejection()).toEqual({ status: 403, code: 'ROOM_CLOSED' });
    expect(parseQueueErrorBody('422 UNSUPPORTED_CONTENT')).toEqual({
      status: 422,
      code: 'UNSUPPORTED_CONTENT',
    });
    expect(parseQueueErrorBody('429 RATE_LIMITED 5')).toEqual({
      status: 429,
      code: 'RATE_LIMITED',
      retryAfterSeconds: 5,
    });
    expect(parseQueueErrorBody('403')).toEqual({ status: 403 });
  });

  it('subscribes to the open channel topic and replaces it when the room changes', () => {
    const service = TestBed.inject(ChatConnectionService);
    connect(service);

    expect(socket.sent.some(frame => frame.includes('destination:/topic/channels/channel-1'))).toBe(
      true,
    );

    service.open('channel-2');

    expect(
      socket.sent.some(
        frame => frame.startsWith('UNSUBSCRIBE') && frame.includes('id:topic-channel-1'),
      ),
    ).toBe(true);
    expect(socket.sent.some(frame => frame.includes('destination:/topic/channels/channel-2'))).toBe(
      true,
    );
  });

  it('reuses client_message_id when the same text is sent again', () => {
    const service = TestBed.inject(ChatConnectionService);
    connect(service);

    service.send('channel-1', 'hola');
    service.send('channel-1', 'hola');

    const bodies = socket.sent
      .filter(frame => frame.startsWith('SEND'))
      .map(
        frame =>
          JSON.parse(parseStompFrames(frame)[0]?.body ?? '{}') as {
            client_message_id?: string;
            parent_message_id?: string;
            reply_type?: string;
          },
      );
    expect(bodies[0]?.client_message_id).toBe(bodies[1]?.client_message_id);
    expect(bodies[0]?.reply_type).toBeUndefined();
    expect(bodies[0]?.parent_message_id).toBeUndefined();

    service.send('channel-1', 'respuesta', {
      parentMessageId: 'msg-9',
      replyType: 'QUOTE',
    });
    const reply = JSON.parse(
      parseStompFrames(socket.sent.filter(frame => frame.startsWith('SEND')).at(-1) ?? '')[0]
        ?.body ?? '{}',
    ) as { parent_message_id?: string; reply_type?: string; content?: string };
    expect(reply.content).toBe('respuesta');
    expect(reply.parent_message_id).toBe('msg-9');
    expect(reply.reply_type).toBe('QUOTE');
  });

  it('reads a STOMP ERROR frame as a plain rejection', () => {
    const service = TestBed.inject(ChatConnectionService);
    connect(service);
    socket.onmessage?.({
      data: encodeStompFrame('ERROR', {}, '413 PAYLOAD_TOO_LARGE'),
    });

    expect(service.rejection()).toEqual({
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
    });
  });

  it('reconnects and subscribes to the open topic again', () => {
    vi.useFakeTimers();
    try {
      const service = TestBed.inject(ChatConnectionService);
      connect(service);
      socket.sent = [];
      socket.onclose?.();

      expect(service.linkState()).toBe('reconnecting');
      vi.advanceTimersByTime(800);
      socket.onopen?.();
      socket.onmessage?.({ data: encodeStompFrame('CONNECTED', { version: '1.2' }) });

      expect(service.linkState()).toBe('connected');
      expect(
        socket.sent.some(frame => frame.includes('destination:/topic/channels/channel-1')),
      ).toBe(true);
      expect(socket.sent.some(frame => frame.includes('x-last-ack-id'))).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('maps a live ACTIVE status to an open room', () => {
    const service = TestBed.inject(ChatConnectionService);
    connect(service);
    socket.onmessage?.({
      data: encodeStompFrame(
        'MESSAGE',
        { destination: '/user/queue/channel-status' },
        JSON.stringify({ channelId: 'channel-1', status: 'ACTIVE' }),
      ),
    });

    expect(service.channelStatus()?.status).toBe('OPEN');
  });
});
