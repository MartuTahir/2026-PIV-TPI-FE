import { ViewMode } from '@2026-p4-fe/ui';

export type { ViewMode };

/** Storage key where the user's/admin's default view mode preference is saved. */
export const DEFAULT_VIEW_MODE_STORAGE_KEY = 'tpi.view.defaultMode';

/**
 * Returns the globally configured default view mode ('cards' or 'list').
 * Defaults to 'cards' when storage is unreadable, empty or invalid.
 */
export function readDefaultViewMode(): ViewMode {
  try {
    const stored = localStorage.getItem(DEFAULT_VIEW_MODE_STORAGE_KEY);
    return stored === 'cards' || stored === 'list' ? stored : 'cards';
  } catch {
    return 'cards';
  }
}

/**
 * Persists the globally configured default view mode.
 *
 * @param mode default layout to remember ('cards' or 'list')
 */
export function persistDefaultViewMode(mode: ViewMode): void {
  try {
    localStorage.setItem(DEFAULT_VIEW_MODE_STORAGE_KEY, mode);
  } catch {
    // Persistence is optional.
  }
}

/**
 * Layout (cards or list) a screen remembered in a previous visit.
 *
 * Anything unreadable, unknown or blocked by the browser gives `fallback` (or the default view mode
 * if no fallback is passed), so the screen always renders with a valid layout.
 *
 * @param key per-screen storage key
 * @param fallback layout of a first visit, or when storage cannot be read
 */
export function readPersistedViewMode(key: string, fallback?: ViewMode): ViewMode {
  try {
    const stored = localStorage.getItem(key);
    if (stored === 'cards' || stored === 'list') {
      return stored;
    }
    return fallback ?? readDefaultViewMode();
  } catch {
    return fallback ?? readDefaultViewMode();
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
