import { TestBed } from '@angular/core/testing';

import {
  CHAT_WEB_SOCKET_FACTORY,
  ChatConnectionService,
  parseQueueErrorBody,
} from './chat-connection.service';
import { encodeStompFrame, type StompSocket } from './chat-stomp';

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

  beforeEach(() => {
    socket = new FakeSocket();
    TestBed.configureTestingModule({
      providers: [{ provide: CHAT_WEB_SOCKET_FACTORY, useValue: (): FakeSocket => socket }],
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
          type: 'MESSAGE',
          clientMessageId: 'msg-1',
          channelId: 'channel-1',
          content: 'hola',
          authorId: 'user-2',
        }),
      ),
    });

    expect(service.incomingMessage()).toEqual({
      type: 'MESSAGE',
      id: undefined,
      clientMessageId: 'msg-1',
      channelId: 'channel-1',
      content: 'hola',
      body: undefined,
      authorId: 'user-2',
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
    expect(parseQueueErrorBody('429 RATE_LIMITED')).toEqual({
      status: 429,
      code: 'RATE_LIMITED',
    });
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
