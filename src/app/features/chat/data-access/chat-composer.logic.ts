import type { ChatChannelAccess, ChatChannelStatus, ChatQueueError } from './chat.models';

export const CLOSED_CHANNEL_MESSAGE =
  'El curso asociado a este chat ha finalizado. La conversación se encuentra cerrada.';

export const ATTACHMENT_BLOCKED_MESSAGE =
  'Solo se admite texto. Los archivos adjuntos no están permitidos.';

/** A channel is closed when the course ended (`READ_ONLY`) or access is `CLOSED`. */
export function isConversationClosed(
  status: ChatChannelStatus | null | undefined,
  access: ChatChannelAccess | null | undefined,
): boolean {
  return status === 'READ_ONLY' || access === 'CLOSED';
}

/**
 * True when a clipboard or drop payload carries a file or blob.
 * Plain text (`text/plain`) is allowed.
 */
export function clipboardHasBlockedPayload(data: DataTransfer | null): boolean {
  if (!data) {
    return false;
  }
  if (data.files.length > 0) {
    return true;
  }
  return Array.from(data.items).some(item => item.kind === 'file');
}

/** How the room screen should react to a broker or REST rejection. */
export interface ChatSendFailure {
  text: string | null;
  closesRoom: boolean;
  retryAfterSeconds: number | null;
}

/** Maps a backend status and reason onto the copy the room is allowed to show. */
export function describeChatSendFailure(error: ChatQueueError): ChatSendFailure {
  if (error.status === 422 && error.code === 'ROOM_CLOSED') {
    return { text: null, closesRoom: true, retryAfterSeconds: null };
  }
  if (error.code === 'UNSUPPORTED_CONTENT') {
    return {
      text: 'Formato de contenido no admitido.',
      closesRoom: false,
      retryAfterSeconds: null,
    };
  }
  if (error.code === 'BLANK') {
    return { text: 'El mensaje está vacío.', closesRoom: false, retryAfterSeconds: null };
  }
  if (error.code === 'TOO_LONG') {
    return {
      text: 'El mensaje supera los 2000 caracteres.',
      closesRoom: false,
      retryAfterSeconds: null,
    };
  }
  if (error.status === 415 || error.code === 'UNSUPPORTED_MEDIA_TYPE') {
    return { text: 'Solo se acepta JSON.', closesRoom: false, retryAfterSeconds: null };
  }
  if (error.status === 413 || error.code === 'PAYLOAD_TOO_LARGE') {
    return { text: 'El mensaje es demasiado grande.', closesRoom: false, retryAfterSeconds: null };
  }
  if (
    (error.status === 429 || error.code === 'RATE_LIMITED') &&
    typeof error.retryAfterSeconds === 'number'
  ) {
    return {
      text: `Esperá ${error.retryAfterSeconds} segundos antes de enviar de nuevo.`,
      closesRoom: false,
      retryAfterSeconds: error.retryAfterSeconds,
    };
  }
  if (error.code === 'BLOCKED') {
    return { text: 'El mensaje no se pudo enviar.', closesRoom: false, retryAfterSeconds: null };
  }
  if (error.status === 403 || error.code === 'NOT_A_MEMBER') {
    return {
      text: 'No tenés permiso para enviar en este canal.',
      closesRoom: false,
      retryAfterSeconds: null,
    };
  }
  return { text: 'No se pudo enviar el mensaje.', closesRoom: false, retryAfterSeconds: null };
}
