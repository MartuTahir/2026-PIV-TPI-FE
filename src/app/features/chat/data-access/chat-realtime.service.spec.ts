import { TestBed } from '@angular/core/testing';

import { ChatRealtimeService, CHAT_WEB_SOCKET_FACTORY } from './chat-realtime.service';
import { encodeStompFrame, parseStompFrames, type StompSocket } from './chat-stomp';
import type { ChatStompSendPayload } from './chat.models';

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

describe('ChatRealtimeService', () => {
  let socket: FakeSocket;

  beforeEach(() => {
    socket = new FakeSocket();
    TestBed.configureTestingModule({
      providers: [{ provide: CHAT_WEB_SOCKET_FACTORY, useValue: (): FakeSocket => socket }],
    });
  });

  it('subscribes to channel status and errors after CONNECTED', () => {
    const service = TestBed.inject(ChatRealtimeService);

    service.open('channel-1');
    socket.onopen?.();
    socket.onmessage?.({ data: encodeStompFrame('CONNECTED', { version: '1.2' }) });

    expect(service.connected()).toBe(true);
    expect(
      socket.sent.some(frame => frame.includes('destination:/user/queue/channel-status')),
    ).toBe(true);
    expect(socket.sent.some(frame => frame.includes('destination:/user/queue/errors'))).toBe(true);
  });

  it('sends plain text to /app/channels/{id}/send', () => {
    const service = TestBed.inject(ChatRealtimeService);
    service.open('channel-1');
    socket.onopen?.();
    socket.onmessage?.({ data: encodeStompFrame('CONNECTED', { version: '1.2' }) });

    service.send('channel-1', 'hola');

    const sent = socket.sent.find(frame => frame.startsWith('SEND'));
    expect(sent).toContain('destination:/app/channels/channel-1/send');
    const frame = parseStompFrames(sent ?? '')[0];
    const payload = JSON.parse(frame?.body ?? '{}') as ChatStompSendPayload;
    expect(payload.content).toBe('hola');
    expect(payload.client_message_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(payload.parent_message_id).toBeUndefined();
    expect(payload.reply_type).toBeUndefined();
  });

  it('applies a READ_ONLY status for the open channel', () => {
    const service = TestBed.inject(ChatRealtimeService);
    service.open('channel-1');
    socket.onopen?.();
    socket.onmessage?.({ data: encodeStompFrame('CONNECTED', { version: '1.2' }) });
    socket.onmessage?.({
      data: encodeStompFrame(
        'MESSAGE',
        { destination: '/user/queue/channel-status' },
        JSON.stringify({ channelId: 'channel-1', status: 'READ_ONLY', access: 'CLOSED' }),
      ),
    });

    expect(service.channelStatus()).toEqual({
      channelId: 'channel-1',
      status: 'READ_ONLY',
      access: 'CLOSED',
    });
  });

  it('stores a queue rejection', () => {
    const service = TestBed.inject(ChatRealtimeService);
    service.open('channel-1');
    socket.onopen?.();
    socket.onmessage?.({ data: encodeStompFrame('CONNECTED', { version: '1.2' }) });
    socket.onmessage?.({
      data: encodeStompFrame(
        'MESSAGE',
        { destination: '/user/queue/errors' },
        JSON.stringify({ status: 429, detail: 'Demasiados mensajes' }),
      ),
    });

    expect(service.rejection()).toEqual({ status: 429, detail: 'Demasiados mensajes' });
  });
});
