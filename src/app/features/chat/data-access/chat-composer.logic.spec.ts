import {
  ATTACHMENT_BLOCKED_MESSAGE,
  CLOSED_CHANNEL_MESSAGE,
  clipboardHasBlockedPayload,
  describeChatSendFailure,
  isConversationClosed,
} from './chat-composer.logic';

describe('chat composer rules', () => {
  it('closes the composer for READ_ONLY and CLOSED', () => {
    expect(isConversationClosed('READ_ONLY', 'OPEN')).toBe(true);
    expect(isConversationClosed('OPEN', 'CLOSED')).toBe(true);
    expect(isConversationClosed('OPEN', 'OPEN')).toBe(false);
    expect(isConversationClosed(undefined, undefined)).toBe(false);
  });

  it('keeps the accessible copy stable', () => {
    expect(CLOSED_CHANNEL_MESSAGE).toBe(
      'El curso asociado a este chat ha finalizado. La conversación se encuentra cerrada.',
    );
    expect(ATTACHMENT_BLOCKED_MESSAGE).toBe(
      'Solo se admite texto. Los archivos adjuntos no están permitidos.',
    );
  });

  it('blocks clipboard files and allows text-only payloads', () => {
    const file = new File(['x'], 'nota.txt', { type: 'text/plain' });
    const withFile = {
      files: [file],
      items: [{ kind: 'file' }],
    } as unknown as DataTransfer;
    const textOnly = {
      files: [],
      items: [{ kind: 'string' }],
    } as unknown as DataTransfer;

    expect(clipboardHasBlockedPayload(withFile)).toBe(true);
    expect(clipboardHasBlockedPayload(textOnly)).toBe(false);
    expect(clipboardHasBlockedPayload(null)).toBe(false);
  });

  it('translates broker reasons without treating ROOM_CLOSED as an invalid message', () => {
    expect(describeChatSendFailure({ status: 422, code: 'ROOM_CLOSED' })).toEqual({
      text: null,
      closesRoom: true,
      retryAfterSeconds: null,
    });
    expect(describeChatSendFailure({ status: 422, code: 'UNSUPPORTED_CONTENT' }).text).toBe(
      'Formato de contenido no admitido.',
    );
    expect(describeChatSendFailure({ status: 400, code: 'BLANK' }).text).toBe(
      'El mensaje está vacío.',
    );
    expect(describeChatSendFailure({ status: 400, code: 'TOO_LONG' }).text).toBe(
      'El mensaje supera los 2000 caracteres.',
    );
    expect(
      describeChatSendFailure({ status: 429, code: 'RATE_LIMITED', retryAfterSeconds: 5 }),
    ).toEqual({
      text: 'Esperá 5 segundos antes de enviar de nuevo.',
      closesRoom: false,
      retryAfterSeconds: 5,
    });
  });
});
