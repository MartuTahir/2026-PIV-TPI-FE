/**
 * Inventory of the Roadmap module (HU-35, T-35.4).
 *
 * Mirrors the `InventoryView` / `InventoryItemView` records of
 * `tpi-roadmap` branch `feature/t-35-1-endpoint-inventario`
 * (`InventoryDtos.java`), proxied from Accounting:
 *
 *   GET /api/roadmap/courses/{courseId}/inventory  ->  InventoryView
 *
 * OPEN QUESTIONS for the team (Alonso / baltasarrodriguezdev), deliberately NOT
 * resolved here, only recorded so the mapping is a single place to revisit:
 *
 * 1. Envelope. `AGENTS.md` (Backend Communication) mandates `ApiResponse<T>` for
 *    single-item endpoints, but T-35.1 returns the record bare. Until the team
 *    decides, {@link InventoryView} is shaped as the bare record, which is what
 *    the backend actually emits.
 * 2. `status`. The backend types it as a free-form `String` (`InventoryItem`),
 *    not as an enum. The FE therefore uses a tolerant union: the three known
 *    values keep autocomplete, and any other string is preserved instead of
 *    being dropped or crashing the template.
 * 3. Two sources of lives, both live. `BankDataPort.getLives(studentId,
 *    courseCohortId)` already exists in this feature and documents "max PAR-12 = 3",
 *    while `InventoryView` carries `currentLives` / `reservedLives` / `freeLives`
 *    from Accounting. Nothing here supersedes either one: this screen reads
 *    `InventoryView.currentLives` because that is the field the HUD was specified to
 *    show, NOT because `getLives()` was retired or replaced. Whether both survive,
 *    which one owns the truth, or whether they agree is undecided and belongs to the
 *    team. Note they are not trivially reconcilable either: different owners
 *    (Bank vs Accounting) and opposite parameter order.
 */

/** Statuses the UI knows how to label. Anything else is rendered as-is (see {@link InventoryStatus}). */
export const KNOWN_INVENTORY_STATUSES = ['AVAILABLE', 'EQUIPPED', 'CONSUMED'] as const;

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

/** Spanish label per known status; unknown values fall back to the raw string. */
export const INVENTORY_STATUS_LABEL: Record<KnownInventoryStatus, string> = {
  AVAILABLE: 'disponible',
  EQUIPPED: 'equipado',
  CONSUMED: 'consumido',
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

/** Why an equip/unequip was refused. Maps 1:1 to the BDD rejections of T-35.5. */
export type EquipRejectionReason =
  'NOT_OWNED' | 'NO_USES_LEFT' | 'NO_FREE_LIVES' | 'ALREADY_EQUIPPED' | 'NOTHING_EQUIPPED';

/**
 * Result of an equip/unequip command.
 *
 * LOCAL SHAPE, NOT A CONTRACT. T-35.2 (the async equip command on
 * `accounting.inventory.commands`) is still frozen, so the real response body is
 * undefined. This type exists only so the UI has something to render against the
 * in-memory adapter; it must be revisited when the command lands.
 */
export interface EquipResult {
  readonly ok: boolean;
  readonly itemInstanceId: string;
  readonly status: InventoryStatus;
  readonly currentLives: number;
  readonly freeLives: number;
  /** null when `ok` is true. */
  readonly reason: EquipRejectionReason | null;
}

/** Why an item cannot be equipped right now, or null when it can. */
export function equipBlocker(
  item: InventoryItemView,
  freeLives: number,
): EquipRejectionReason | null {
  if (item.status === 'EQUIPPED') return 'ALREADY_EQUIPPED';
  if (item.status === 'CONSUMED') return 'NO_USES_LEFT';
  if (item.remainingUses <= 0) return 'NO_USES_LEFT';
  if (freeLives <= 0) return 'NO_FREE_LIVES';
  return null;
}

/** True when the student may equip this item with the lives currently free. */
export function isEquippable(item: InventoryItemView, freeLives: number): boolean {
  return equipBlocker(item, freeLives) === null;
}

/** Spanish explanation for a blocker, shown next to the disabled button. */
export const EQUIP_BLOCKER_LABEL: Record<EquipRejectionReason, string> = {
  NOT_OWNED: 'No te pertenece',
  NO_USES_LEFT: 'Sin usos restantes',
  NO_FREE_LIVES: 'No tenés vidas libres',
  ALREADY_EQUIPPED: 'Ya está equipado',
  NOTHING_EQUIPPED: 'No hay nada equipado',
};
