import { ViewMode } from '@2026-p4-fe/ui';

/**
 * The view of a list the professor chose last (`list-views` skill).
 * @param key the `tpi.view.<feature>.<screen>` key of the screen
 * @returns `cards` when it was saved, otherwise the list
 */
export const savedViewMode = (key: string): ViewMode => {
  try {
    return localStorage.getItem(key) === 'cards' ? 'cards' : 'list';
  } catch {
    return 'list';
  }
};

/**
 * Remembers the view of a list for the next visit.
 * @param key the `tpi.view.<feature>.<screen>` key of the screen
 * @param mode the chosen view
 */
export const saveViewMode = (key: string, mode: ViewMode): void => {
  try {
    localStorage.setItem(key, mode);
  } catch {
    // The preference is a convenience: without storage the default view is used.
  }
};
