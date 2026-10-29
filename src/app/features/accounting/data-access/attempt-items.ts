import type { BackendInventoryItem } from './accounting-http/backend-accounting.dto';
import { type ItemArt, itemArt } from './item-art';

/** An item instance an attempt entered with. */
export interface AttemptItem {
  id: string;
  name: string;
  /** Sprite of the item; missing when it was kept without one. */
  art?: ItemArt;
}

/**
 * Where an item of the attempt stands. While the attempt runs it is reserved or was not taken;
 * once it is over the result spent it, it went back to the backpack, or Accounting has not
 * settled the attempt yet.
 */
export type AttemptItemOutcome = 'reserved' | 'notTaken' | 'consumed' | 'returned' | 'pending';

const STORAGE_PREFIX = 'educa_attempt_items:';
const HIDDEN_PREFIX = 'educa_attempt_items_hidden:';

/**
 * Items Accounting says it reserved for this challenge. Empty while Accounting does not send
 * `reservedChallengeId`: a reservation left over from another attempt must not pass for this one.
 * @param items every instance of the student in the course
 * @param challengeId challenge of the attempt
 */
export function reservedFor(
  items: readonly BackendInventoryItem[],
  challengeId: string,
): AttemptItem[] {
  return items
    .filter(item => item.status === 'RESERVED' && item.reservedChallengeId === challengeId)
    .map(toAttemptItem);
}

/**
 * Where an entry item stands while the attempt runs: the Motor reserved it, or the challenge did
 * not take it (its policy accepts fewer items, or the reservation is not visible yet).
 */
export function stateOf(
  item: AttemptItem,
  items: readonly BackendInventoryItem[],
): 'reserved' | 'notTaken' {
  const now = items.find(unit => unit.itemInstanceId === item.id);
  return now?.status === 'RESERVED' ? 'reserved' : 'notTaken';
}

/**
 * Items this challenge consumed, as Accounting records them. Only Accounting can tell, so it is
 * empty while it does not send `consumedChallengeId`.
 */
export function consumedBy(
  items: readonly BackendInventoryItem[],
  challengeId: string,
): AttemptItem[] {
  return items
    .filter(item => item.status === 'CONSUMED' && item.consumedChallengeId === challengeId)
    .map(toAttemptItem);
}

/**
 * What became of an item the attempt entered with. A reserved instance (or one not listed) is
 * still waiting for the settlement; a consumed one was spent, unless Accounting says another
 * challenge spent it; anything else is back in the backpack.
 */
export function outcomeOf(
  item: AttemptItem,
  items: readonly BackendInventoryItem[],
  challengeId: string,
): AttemptItemOutcome {
  const now = items.find(unit => unit.itemInstanceId === item.id);
  if (!now || now.status === 'RESERVED') return 'pending';
  if (now.status === 'CONSUMED') {
    return now.consumedChallengeId == null || now.consumedChallengeId === challengeId
      ? 'consumed'
      : 'returned';
  }
  return 'returned';
}

/**
 * The items an attempt entered with, as this tab saw them, with the course and challenge they
 * belong to, so the attempt screen does not depend on its address to read them again.
 */
export interface AttemptEntry {
  items: AttemptItem[];
  courseId?: string;
  challengeId?: string;
}

/** The entry of an attempt kept for the tab; null when this tab never saw it. */
export function readAttemptItems(attemptId: string): AttemptEntry | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + attemptId);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { items, courseId, challengeId } = parsed as Record<string, unknown>;
    if (!Array.isArray(items)) return null;
    return {
      items: items.filter(isAttemptItem),
      ...(typeof courseId === 'string' ? { courseId } : {}),
      ...(typeof challengeId === 'string' ? { challengeId } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Keeps the items an attempt entered with, so the result can tell which were spent after
 * Accounting moves them out of RESERVED.
 */
export function saveAttemptItems(attemptId: string, entry: AttemptEntry): void {
  try {
    sessionStorage.setItem(STORAGE_PREFIX + attemptId, JSON.stringify(entry));
  } catch {
    // Without storage the result falls back to what Accounting records.
  }
}

/** True when the student closed the items of this attempt. */
export function isAttemptItemsHidden(attemptId: string): boolean {
  try {
    return sessionStorage.getItem(HIDDEN_PREFIX + attemptId) === '1';
  } catch {
    return false;
  }
}

/** Remembers for the tab that the student closed the items of this attempt. */
export function hideAttemptItems(attemptId: string): void {
  try {
    sessionStorage.setItem(HIDDEN_PREFIX + attemptId, '1');
  } catch {
    // Without storage the box is closed only until the page is opened again.
  }
}

function toAttemptItem(item: BackendInventoryItem): AttemptItem {
  return {
    id: item.itemInstanceId,
    name: item.itemName,
    art: itemArt(item.itemType, item.maxCharges),
  };
}

function isAttemptItem(value: unknown): value is AttemptItem {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item['id'] === 'string' &&
    typeof item['name'] === 'string' &&
    (item['art'] === undefined || isItemArt(item['art']))
  );
}

function isItemArt(value: unknown): value is ItemArt {
  if (typeof value !== 'object' || value === null) return false;
  const art = value as Record<string, unknown>;
  return typeof art['kind'] === 'string' && typeof art['tier'] === 'number';
}
