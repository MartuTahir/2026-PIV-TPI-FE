const UUID_TEXT = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const STUDENT_PREFIX = /^estudiante(?:\s+[0-9a-f]{4,})?$/i;

/** A label built from an id, not from the person's name. */
export function isPlaceholderPersonName(value: string | null | undefined): boolean {
  const name = value?.trim() ?? '';
  if (!name) return true;
  if (UUID_TEXT.test(name)) return true;
  if (STUDENT_PREFIX.test(name)) return true;
  return /^(participante|un usuario|desconocido)$/i.test(name);
}

/** First and last name, or null when the profile has no real name. */
export function joinedPersonName(
  firstNames: string | null | undefined,
  lastNames: string | null | undefined,
): string | null {
  const full = `${firstNames ?? ''} ${lastNames ?? ''}`.replace(/\s+/g, ' ').trim();
  return isPlaceholderPersonName(full) ? null : full;
}
