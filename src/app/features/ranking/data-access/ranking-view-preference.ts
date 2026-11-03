import { ViewMode } from '@2026-p4-fe/ui';

import type { RankingOrder } from './ranking.models';

export const RANKING_VIEW_STORAGE_KEY = 'tpi.view.ranking.list';
export const RANKING_PICKER_VIEW_STORAGE_KEY = 'tpi.view.ranking.picker';

/** The rows are easier to scan for the whole cohort, so the ranking opens in list view. */
export const DEFAULT_RANKING_VIEW: ViewMode = 'list';
export const DEFAULT_RANKING_PICKER_VIEW: ViewMode = 'cards';

/** Reads the ranking view mode stored in previous sessions. */
export function readRankingView(): ViewMode {
  try {
    const value = localStorage.getItem(RANKING_VIEW_STORAGE_KEY);
    return value === 'cards' || value === 'list' ? value : DEFAULT_RANKING_VIEW;
  } catch {
    return DEFAULT_RANKING_VIEW;
  }
}

/** Stores the ranking view mode choice. Storage errors are caught and ignored. */
export function storeRankingView(mode: ViewMode): void {
  try {
    localStorage.setItem(RANKING_VIEW_STORAGE_KEY, mode);
  } catch {
    // Local storage may be disabled or restricted in private browsing.
  }
}

/** Reads the course picker view mode stored in previous sessions. */
export function readRankingPickerView(): ViewMode {
  try {
    const value = localStorage.getItem(RANKING_PICKER_VIEW_STORAGE_KEY);
    return value === 'cards' || value === 'list' ? value : DEFAULT_RANKING_PICKER_VIEW;
  } catch {
    return DEFAULT_RANKING_PICKER_VIEW;
  }
}

/** Stores the course picker view mode choice. Storage errors are caught and ignored. */
export function storeRankingPickerView(mode: ViewMode): void {
  try {
    localStorage.setItem(RANKING_PICKER_VIEW_STORAGE_KEY, mode);
  } catch {
    // Local storage may be disabled or restricted in private browsing.
  }
}

export const RANKING_SCENE_STORAGE_KEY = 'tpi.view.ranking.scene';

/** Whether a staff member looks at the 3D scene instead of the plain page, in this browser. */
export function readRankingScene(): boolean {
  try {
    return localStorage.getItem(RANKING_SCENE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/** Stores the staff choice of the 3D scene. Storage errors are caught and ignored. */
export function storeRankingScene(scene: boolean): void {
  try {
    localStorage.setItem(RANKING_SCENE_STORAGE_KEY, String(scene));
  } catch {
    // Local storage may be disabled or restricted in private browsing.
  }
}

export const RANKING_ORDER_STORAGE_KEY = 'tpi.view.ranking.order';

/**
 * Order a staff member picked to look at the ranking (XP or grade). It is only their view, kept in
 * this browser: null when they never picked one, so the course order applies.
 */
export function readRankingViewOrder(): RankingOrder | null {
  try {
    const value = localStorage.getItem(RANKING_ORDER_STORAGE_KEY);
    return value === 'XP' || value === 'SCORE' ? value : null;
  } catch {
    return null;
  }
}

/** Stores the order a staff member looks at the ranking with. Storage errors are ignored. */
export function storeRankingViewOrder(order: RankingOrder): void {
  try {
    localStorage.setItem(RANKING_ORDER_STORAGE_KEY, order);
  } catch {
    // Local storage may be disabled or restricted in private browsing.
  }
}
