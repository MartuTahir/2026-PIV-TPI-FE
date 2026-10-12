const CHAT_TITLE = /^chat:(direct|group):([0-9a-f-]{36})$/i;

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
    return title;
  }
  // A blank name counts as missing, like a null one.
  let name = 'un compañero';
  const trimmedName = senderName?.trim();
  if (trimmedName) {
    name = trimmedName;
  }
  if (match[1].toLowerCase() === 'group') {
    return `Alumno: ${name} publicó en el canal grupal`;
  }
  return `Alumno: ${name} te envió un mensaje`;
}
