import type { ViewMode } from '@2026-p4-fe/ui';

/** Browser slot of the view the teacher picked for this screen (a UI preference, never a token). */
export const MAP_VIEW_STORAGE_KEY = 'tpi.view.roadmap.courseMap';

/** The graph is the default: it is what the map opens with, and the list is the alternative. */
export const DEFAULT_MAP_VIEW: ViewMode = 'cards';

/** View of the map the teacher picked in a previous visit, or the default one. */
export function readMapViewMode(): ViewMode {
  try {
    const value = localStorage.getItem(MAP_VIEW_STORAGE_KEY);
    return value === 'cards' || value === 'list' ? value : DEFAULT_MAP_VIEW;
  } catch {
    return DEFAULT_MAP_VIEW;
  }
}

/** Stores the view of the map. A disabled storage only loses the preference, never the screen. */
export function storeMapViewMode(mode: ViewMode): void {
  try {
    localStorage.setItem(MAP_VIEW_STORAGE_KEY, mode);
  } catch {
    // Local storage may be disabled or restricted in private browsing.
  }
}
