import type { ChatChannelAccess, ChatChannelStatus } from './chat.models';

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
