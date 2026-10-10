import { chatWebSocketUrl, encodeStompFrame, parseStompFrames } from './chat-stomp';

describe('STOMP frames', () => {
  it('encodes a CONNECT frame terminated by a null octet', () => {
    const frame = encodeStompFrame('CONNECT', { 'accept-version': '1.2', 'heart-beat': '0,0' });

    expect(frame.startsWith('CONNECT\naccept-version:1.2\nheart-beat:0,0\n\n')).toBe(true);
    expect(frame.endsWith('\0')).toBe(true);
  });

  it('parses a MESSAGE frame body', () => {
    const raw = encodeStompFrame(
      'MESSAGE',
      { destination: '/user/queue/channel-status', subscription: 'channel-status' },
      '{"status":"READ_ONLY"}',
    );

    const [frame] = parseStompFrames(raw);

    expect(frame?.command).toBe('MESSAGE');
    expect(frame?.headers['destination']).toBe('/user/queue/channel-status');
    expect(frame?.body).toBe('{"status":"READ_ONLY"}');
  });

  it('builds a same-host websocket url', () => {
    expect(chatWebSocketUrl({ protocol: 'http:', host: 'localhost:4200' })).toBe(
      'ws://localhost:4200/api/notifications/chat/ws',
    );
    expect(chatWebSocketUrl({ protocol: 'https:', host: 'tpi.example' })).toBe(
      'wss://tpi.example/api/notifications/chat/ws',
    );
  });
});
