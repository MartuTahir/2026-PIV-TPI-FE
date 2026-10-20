/** Name of a country in the given locale, falling back to its ISO code. */
export function countryName(code: string, locale = 'es-AR'): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Current time in an IANA zone, or `null` when there is no zone or the browser does not know it. */
export function localTimeIn(
  timeZone: string | null | undefined,
  locale: string,
  now: number,
): string | null {
  if (!timeZone) return null;
  try {
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      timeZone,
    }).format(new Date(now));
  } catch {
    return null;
  }
}
