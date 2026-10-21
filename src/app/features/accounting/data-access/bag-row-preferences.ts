import { BAG_ROWS } from './equip-layout';
import type { BagRow, RowPreferences } from './equip-layout';

/**
 * Row the student put each equipped item in, per course. Accounting only keeps which items are
 * EQUIPPED, not where they sit, so this is a display preference of this browser: it holds item
 * instance ids and rows, nothing sensitive. Storage may be unavailable (private mode, blocked
 * site data): then the backpack simply lays the items out again.
 */
const KEY = (courseId: string): string => `tpi.accounting.bag-rows.${courseId}`;

function isRow(value: unknown): value is BagRow {
  return typeof value === 'string' && (BAG_ROWS as readonly string[]).includes(value);
}

export function loadRowPreferences(courseId: string): RowPreferences {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY(courseId)) ?? '{}');
    if (typeof raw !== 'object' || raw === null) return {};
    return Object.fromEntries(Object.entries(raw).filter(([, row]) => isRow(row)));
  } catch {
    return {};
  }
}

export function saveRowPreferences(courseId: string, preferences: RowPreferences): void {
  try {
    localStorage.setItem(KEY(courseId), JSON.stringify(preferences));
  } catch {
    // Only a display preference: losing it lays the items out again.
  }
}
