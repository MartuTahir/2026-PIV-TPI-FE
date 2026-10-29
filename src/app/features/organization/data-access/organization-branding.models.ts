/** Same limits as the Users branding contract: https only, up to 2048 characters. */
export const LOGO_URL_MAX_LENGTH = 2048;
export const DISPLAY_NAME_MAX_LENGTH = 160;

export type LogoUrlProblem = 'invalid' | 'tooLong';

/** Returns why a logo URL is unusable, or null when it is empty or a valid https URL. */
export function logoUrlProblem(value: string): LogoUrlProblem | null {
  const url = value.trim();
  if (!url) return null;
  if (url.length > LOGO_URL_MAX_LENGTH) return 'tooLong';
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname ? null : 'invalid';
  } catch {
    return 'invalid';
  }
}
