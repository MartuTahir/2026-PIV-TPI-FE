import type { BackendInventoryItem } from './accounting-http/backend-accounting.dto';

/** An item instance an attempt entered with. */
export interface AttemptItem {
  id: string;
  name: string;
}

/**
 * What became of an item once the attempt is over: the result spent it, it went back to the
 * backpack, or Accounting has not settled the attempt yet.
 */
export type AttemptItemOutcome = 'consumed' | 'returned' | 'pending';

const STORAGE_PREFIX = 'educa_attempt_items:';

/**
 * Items reserved for this challenge. When Accounting does not say which challenge reserved an
 * instance, every reserved one counts: a student has one attempt in progress at a time.
 * @param items every instance of the student in the course
 * @param challengeId challenge of the attempt
 */
export function reservedFor(
  items: readonly BackendInventoryItem[],
  challengeId: string,
): AttemptItem[] {
  return items
    .filter(
      item =>
        item.status === 'RESERVED' &&
        (item.reservedChallengeId == null || item.reservedChallengeId === challengeId),
    )
    .map(toAttemptItem);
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

/** The items an attempt entered with, as this tab saw them; null when it never saw them. */
export function readAttemptItems(attemptId: string): AttemptItem[] | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + attemptId);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isAttemptItem) : null;
  } catch {
    return null;
  }
}

/**
 * Keeps the items an attempt entered with, so the result can tell which were spent after
 * Accounting moves them out of RESERVED.
 */
export function saveAttemptItems(attemptId: string, items: readonly AttemptItem[]): void {
  try {
    sessionStorage.setItem(STORAGE_PREFIX + attemptId, JSON.stringify(items));
  } catch {
    // Without storage the result falls back to what Accounting records.
  }
}

function toAttemptItem(item: BackendInventoryItem): AttemptItem {
  return { id: item.itemInstanceId, name: item.itemName };
}

function isAttemptItem(value: unknown): value is AttemptItem {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item['id'] === 'string' && typeof item['name'] === 'string';
}
