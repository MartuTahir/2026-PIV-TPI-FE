/** One STOMP frame. Body is the text after the blank line, without the null octet. */
export interface StompFrame {
  command: string;
  headers: Record<string, string>;
  body: string;
}

/** Minimal socket surface used by the chat session. Tests replace it. */
export interface StompSocket {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: string }) => void) | null;
  onerror: (() => void) | null;
  onclose: (() => void) | null;
}

const NULL_OCTET = '\0';

/** Encodes a STOMP 1.2 frame terminated by a null octet. */
export function encodeStompFrame(
  command: string,
  headers: Record<string, string>,
  body = '',
): string {
  const headerLines = Object.entries(headers).map(([key, value]) => `${key}:${value}`);
  return [command, ...headerLines, '', body].join('\n') + NULL_OCTET;
}

/** Splits a socket chunk into frames. Incomplete trailing data without a null is ignored. */
export function parseStompFrames(raw: string): StompFrame[] {
  const chunks = raw.split(NULL_OCTET).filter(chunk => chunk.trim().length > 0);
  return chunks.map(parseOneFrame);
}

function parseOneFrame(chunk: string): StompFrame {
  const normalized = chunk.replace(/^\n/, '');
  const separator = normalized.indexOf('\n\n');
  const head = separator === -1 ? normalized : normalized.slice(0, separator);
  const body = separator === -1 ? '' : normalized.slice(separator + 2);
  const lines = head.split('\n').filter(line => line.length > 0);
  const command = lines[0] ?? '';
  const headers: Record<string, string> = {};
  for (const line of lines.slice(1)) {
    const index = line.indexOf(':');
    if (index > 0) {
      headers[line.slice(0, index)] = line.slice(index + 1);
    }
  }
  return { command, headers, body };
}

/** Browser WebSocket URL for the proxied STOMP endpoint. */
export function chatWebSocketUrl(locationLike: { protocol: string; host: string }): string {
  const wsProtocol = locationLike.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProtocol}//${locationLike.host}/api/notifications/chat/ws`;
}
