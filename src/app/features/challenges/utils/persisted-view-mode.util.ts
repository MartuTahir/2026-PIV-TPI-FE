import { ViewMode } from '@2026-p4-fe/ui';

/**
 * Layout (cards or list) a screen remembered in a previous visit.
 *
 * Anything unreadable, unknown or blocked by the browser gives `fallback`, so the
 * screen always renders with a valid layout.
 *
 * @param key per-screen storage key
 * @param fallback layout of a first visit, or when storage cannot be read
 */
export function readPersistedViewMode(key: string, fallback: ViewMode): ViewMode {
  try {
    const stored = localStorage.getItem(key);
    return stored === 'cards' || stored === 'list' ? stored : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Remembers the layout of a screen. The layout keeps working when browser storage is
 * unavailable (private windows, blocked site data), so a failure is not reported.
 *
 * @param key per-screen storage key
 * @param mode layout to remember
 */
export function persistViewMode(key: string, mode: ViewMode): void {
  try {
    localStorage.setItem(key, mode);
  } catch {
    // Persistence is optional.
  }
}
