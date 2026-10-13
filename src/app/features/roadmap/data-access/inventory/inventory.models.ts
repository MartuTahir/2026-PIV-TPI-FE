/**
 * Inventory of the Roadmap module (HU-40, T-40.3).
 *
 * Mirrors `InventoryView` / `InventoryItemView` from Accounting (BE T-35.1):
 *   GET /api/roadmap/courses/{courseId}/inventory
 *     -> `{ data: InventoryView, message, success, timestamp }`
 *
 * Notes:
 * - The record arrives inside the standard `ApiResponse` envelope (`ApiEnvelopeAdvice`),
 *   like every other backend endpoint; the HTTP adapter unwraps `data`.
 * - `status` is free-form string; FE uses tolerant union to preserve unknown values.
 */

/**
 * The four states of Accounting's `ItemStatus` state machine:
 * `AVAILABLE -> EQUIPPED -> RESERVED`, with `CONSUMED` as the terminal state.
 */
export const KNOWN_INVENTORY_STATUSES = ['AVAILABLE', 'EQUIPPED', 'RESERVED', 'CONSUMED'] as const;

export type KnownInventoryStatus = (typeof KNOWN_INVENTORY_STATUSES)[number];

/**
 * Tolerant union: `KnownInventoryStatus` for autocomplete, but any other backend
 * string is still assignable. `(string & {})` keeps the literal suggestions
 * instead of collapsing the union to plain `string`.
 */
export type InventoryStatus = KnownInventoryStatus | (string & {});

/** True when the backend sent one of the statuses the UI can label specially. */
export function isKnownInventoryStatus(status: InventoryStatus): status is KnownInventoryStatus {
  return (KNOWN_INVENTORY_STATUSES as readonly string[]).includes(status);
}

/** Dictionary key of the label per known status; unknown values fall back to the raw string. */
export const INVENTORY_STATUS_LABEL: Record<KnownInventoryStatus, string> = {
  AVAILABLE: 'inventoryRm.status.AVAILABLE',
  EQUIPPED: 'inventoryRm.status.EQUIPPED',
  RESERVED: 'inventoryRm.status.RESERVED',
  CONSUMED: 'inventoryRm.status.CONSUMED',
};

export function inventoryStatusLabel(status: InventoryStatus): string {
  return isKnownInventoryStatus(status) ? INVENTORY_STATUS_LABEL[status] : status;
}

/** An item owned by the student, as Accounting reports it. */
export interface InventoryItemView {
  /** Instance being equipped/unequipped (never the catalog id). */
  readonly itemInstanceId: string;
  readonly catalogItemId: string;
  readonly itemName: string;
  readonly itemType: string;
  /** Effect the Motor applies. Free text on the backend side. */
  readonly itemEffect: string;
  /** Which challenges the item applies to. */
  readonly applicableChallengeScope: string;
  readonly status: InventoryStatus;
  readonly maxCharges: number;
  readonly remainingUses: number;
}

/** The whole student inventory screen, as returned by `GET .../inventory`. */
export interface InventoryView {
  /** JSON name is `courseId` even though it holds the course-cohort id. */
  readonly courseId: string;
  readonly studentId: string;
  readonly currentLives: number;
  /** Lives held by open attempts; informational only, never shown as the heart count. */
  readonly reservedLives: number;
  /** Lives the student can still put in play. */
  readonly freeLives: number;
  readonly availableBalance: number;
  readonly items: readonly InventoryItemView[];
  /** true when Accounting did not answer and this is the last known data. */
  readonly stale: boolean;
  /** ISO-8601 instant of the Accounting read. */
  readonly retrievedAt: string;
  /** Degradation notice; null while the data is current. */
  readonly notice: string | null;
}
