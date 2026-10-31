import { DEMO_LIFE_POLICY } from './mock-life-policy';
import type { InventoryItemView, InventoryView } from '../inventory/inventory.models';

/** Stable instance ids so equipping an item survives a reload of the mock. */
const ITEM_UUIDS = {
  extraLife: '50000000-0000-4000-8000-000000000001',
  hint: '50000000-0000-4000-8000-000000000002',
  skipNode: '50000000-0000-4000-8000-000000000003',
  doubleXp: '50000000-0000-4000-8000-000000000004',
  shield: '50000000-0000-4000-8000-000000000005',
  legacy: '50000000-0000-4000-8000-000000000006',
} as const;

/**
 * Items the demo student owns. Deliberately covers every UI branch:
 * equippable, already equipped, consumed, zero uses left, and one with a status
 * the FE does not know (`LEGACY_UNKNOWN`) so the tolerant union in
 * `inventory.models.ts` is exercised by the mock itself.
 */
const ITEM_SEED: readonly InventoryItemView[] = [
  {
    itemInstanceId: ITEM_UUIDS.extraLife,
    catalogItemId: 'ITEM-VIDA-EXTRA',
    itemName: 'Vida extra',
    itemType: 'LIFE',
    itemEffect: 'Recupera una vida al equipar.',
    applicableChallengeScope: 'ALL',
    status: 'AVAILABLE',
    maxCharges: 3,
    remainingUses: 3,
  },
  {
    itemInstanceId: ITEM_UUIDS.hint,
    catalogItemId: 'ITEM-PISTA-50',
    itemName: 'Pista 50%',
    itemType: 'HINT',
    itemEffect: 'Reduce a la mitad el puntaje del desafío.',
    applicableChallengeScope: 'THEORETICAL_ONLY',
    status: 'EQUIPPED',
    maxCharges: 1,
    remainingUses: 0,
  },
  {
    itemInstanceId: ITEM_UUIDS.skipNode,
    catalogItemId: 'ITEM-SALTEAR-NODO',
    itemName: 'Saltar nodo',
    itemType: 'SKIP',
    itemEffect: 'Marca como completado un nodo opcional.',
    applicableChallengeScope: 'NO_EXAMS',
    status: 'AVAILABLE',
    maxCharges: 1,
    remainingUses: 1,
  },
  {
    itemInstanceId: ITEM_UUIDS.doubleXp,
    catalogItemId: 'ITEM-DOBLE-XP',
    itemName: 'Doble XP',
    itemType: 'XP',
    itemEffect: 'Duplica el XP del desafío.',
    applicableChallengeScope: 'ALL',
    status: 'CONSUMED',
    maxCharges: 1,
    remainingUses: 0,
  },
  {
    itemInstanceId: ITEM_UUIDS.shield,
    catalogItemId: 'ITEM-ESCUDO',
    itemName: 'Escudo',
    itemType: 'SHIELD',
    itemEffect: 'Absorbe el primer reintento.',
    applicableChallengeScope: 'PRACTICAL_ONLY',
    status: 'AVAILABLE',
    maxCharges: 2,
    remainingUses: 2,
  },
  {
    // Status the FE has no label for: the backend types `status` as a free String,
    // so this is a real possibility, not a contrivance.
    itemInstanceId: ITEM_UUIDS.legacy,
    catalogItemId: 'ITEM-EXPERIMENTAL',
    itemName: 'Prototipo',
    itemType: 'MISC',
    itemEffect: 'Ítem de la versión anterior.',
    applicableChallengeScope: 'Desconocido',
    status: 'LEGACY_UNKNOWN',
    maxCharges: 1,
    remainingUses: 1,
  },
];

/** Initial balance of this demo fixture; not the effective maximum of a real course. */
export const DEMO_INITIAL_LIVES = DEMO_LIFE_POLICY.initialLives;

/**
 * Initial inventory of a student in a course-cohort: 3 lives, 1 reserved by an open
 * attempt, so 2 free. Mirrors the shape of `InventoryView.from(...)` on the backend.
 *
 * This mock fills `currentLives` from Accounting (T-35.1). That is a property of
 * THIS seed, not a ruling about `BankDataPort.getLives()`, which remains a live and
 * unreconciled source of lives; see open question 3 in `inventory.models.ts`.
 */
export function inventorySeed(
  courseId: string,
  studentId: string,
  initialLives: number = DEMO_INITIAL_LIVES,
): InventoryView {
  const currentLives = Number.isFinite(initialLives) ? Math.max(0, Math.trunc(initialLives)) : 0;
  const reservedLives = Math.min(1, currentLives);
  return {
    courseId,
    studentId,
    currentLives,
    reservedLives,
    freeLives: currentLives - reservedLives,
    availableBalance: 1200,
    items: structuredClone(ITEM_SEED),
    stale: false,
    retrievedAt: '2026-09-26T12:00:00Z',
    notice: null,
  };
}

/** Ids of the seed items, exported so the specs can address them without literals. */
export const INVENTORY_SEED_IDS = ITEM_UUIDS;
