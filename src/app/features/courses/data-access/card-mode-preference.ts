/**
 * Storage key for whether clicking a student course card opens Adventure Mode (true)
 * or simple course detail (false).
 *
 * This is only a local display/navigation preference in this browser: it contains no
 * sensitive data or credentials.
 */
const CARD_OPENS_ADVENTURE_KEY = 'tpi.courses.card-opens-adventure';

/**
 * Loads the user's preference for whether clicking the course card opens Adventure Mode.
 * Defaults to false (simple mode).
 */
export function loadOpensAdventure(): boolean {
  try {
    return localStorage.getItem(CARD_OPENS_ADVENTURE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Saves the user's preference for whether clicking the course card opens Adventure Mode.
 */
export function saveOpensAdventure(value: boolean): void {
  try {
    localStorage.setItem(CARD_OPENS_ADVENTURE_KEY, String(value));
  } catch {
    // Only a display preference: losing it defaults back to simple mode.
  }
}
