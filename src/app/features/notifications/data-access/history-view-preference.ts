import type { ViewMode } from '@2026-p4-fe/ui';

/** `localStorage` key of the cards/list preference of the history page (list-views skill). */
export const HISTORY_VIEW_KEY = 'tpi.view.notifications.history';

/** Notices read as a feed, so the history opens as a list. */
export const DEFAULT_HISTORY_VIEW: ViewMode = 'list';

/** Saved cards/list choice, or the default when storage is empty, invalid or unavailable. */
export function readHistoryView(): ViewMode {
  try {
    const saved = localStorage.getItem(HISTORY_VIEW_KEY);
    return saved === 'cards' || saved === 'list' ? saved : DEFAULT_HISTORY_VIEW;
  } catch {
    return DEFAULT_HISTORY_VIEW;
  }
}

/** Remembers the cards/list choice; a blocked storage only means it is not remembered. */
export function saveHistoryView(mode: ViewMode): void {
  try {
    localStorage.setItem(HISTORY_VIEW_KEY, mode);
  } catch {
    return;
  }
}
