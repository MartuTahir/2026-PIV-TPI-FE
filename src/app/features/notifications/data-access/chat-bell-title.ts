const CHAT_TITLE = /^chat:(direct|group):([0-9a-f-]{36})$/i;
const LEGACY_CHAT_TITLE = /^Alumno:\s*(.+(?:te envió un mensaje|publicó en el canal grupal))$/i;

/** Sender id encoded in a chat bell title, or null when the title is already a sentence. */
export function chatNotificationAuthorId(title: string): string | null {
  return CHAT_TITLE.exec(title.trim())?.[2] ?? null;
}

/**
 * Sentence shown in the bell for a chat alert.
 * A title that is already prose is left as the service stored it.
 */
export function chatNotificationTitle(title: string, senderName: string | null): string {
  const match = CHAT_TITLE.exec(title.trim());
  if (!match) {
    return normalizeChatTitle(title);
  }
  const name = senderName && senderName.trim().length > 0 ? senderName.trim() : 'Un usuario';
  if (match[1].toLowerCase() === 'group') {
    return `${name} publicó en el canal grupal`;
  }
  return `${name} te envió un mensaje`;
}

/** Removes the legacy hardcoded role prefix from already-rendered chat titles. */
export function normalizeChatTitle(title: string): string {
  return LEGACY_CHAT_TITLE.exec(title.trim())?.[1] ?? title;
}
