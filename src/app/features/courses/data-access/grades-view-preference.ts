import { ViewMode } from '@2026-p4-fe/ui';

const STORAGE_KEY = 'tpi.view.courses.grades';

/** The gradebook is dense tabular data, so it opens as a list unless the user picked cards. */
export const DEFAULT_GRADES_VIEW: ViewMode = 'list';

/** Reads the gradebook layout the user picked in a previous visit. */
export function readGradesView(): ViewMode {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'cards' || value === 'list' ? value : DEFAULT_GRADES_VIEW;
  } catch {
    return DEFAULT_GRADES_VIEW;
  }
}

/** Remembers the gradebook layout. Storage failures are ignored. */
export function storeGradesView(mode: ViewMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Storage can be unavailable (private mode, blocked site data): not critical.
  }
}
