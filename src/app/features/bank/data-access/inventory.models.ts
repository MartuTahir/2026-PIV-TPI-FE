import type { ArcadeTone, GenericIconName } from '@2026-p4-fe/ui';

/** Maximum number of items a student can equip for a single challenge type. */
export const MAX_EQUIPPED_ITEMS_PER_CHALLENGE = 3;

/** Challenge categories items can be equipped for. */
export type InventoryChallengeType = 'practical' | 'theoretical' | 'llm';

/** Appearances supported by `generic-badge`. */
export type BadgeAppearance = 'solid' | 'outline';

/**
 * Single source of truth for how each challenge type is rendered with
 * `generic-badge`, wherever it appears. Practical uses `red` rather than
 * `magenta` because the magenta fill token is teal in the light theme and
 * would be indistinguishable from `cyan`.
 */
export const CHALLENGE_TYPE_META: Record<
  InventoryChallengeType,
  { label: string; tone: ArcadeTone; appearance: BadgeAppearance }
> = {
  practical: { label: 'Prácticos', tone: 'red', appearance: 'solid' },
  theoretical: { label: 'Teóricos', tone: 'cyan', appearance: 'solid' },
  llm: { label: 'LLM', tone: 'green', appearance: 'solid' },
};

/**
 * Color family of a course backpack. Each value is resolved to a UI Kit
 * accent token, so the backpack adapts automatically to light/dark themes.
 */
export type BackpackTone = 'red' | 'green' | 'cyan' | 'gold' | 'magenta';

/**
 * Visual description of a course backpack. `imageUrl` is reserved for the
 * definitive asset; while it is absent, a token-based pixel placeholder is drawn.
 */
export interface CourseBackpack {
  tone: BackpackTone;
  /** Library icon drawn on the front pocket. Takes precedence over `emblemText`. */
  emblemIcon?: GenericIconName;
  /** Short text (1-2 chars) drawn on the front pocket, e.g. "A" or "JS". */
  emblemText?: string;
  imageUrl?: string;
}

/** An item the student owns in a course. */
export interface InventoryItem {
  id: string;
  name: string;
  icon: GenericIconName;
  description?: string;
  /**
   * Units the student owns. Equipping does not change it: only a definitive
   * consumption would. How many are free is derived (see `getAvailableItems`).
   */
  quantity: number;
  /** Uses left before the item is consumed (Accounting `remaining_uses`). */
  remainingUses?: number;
  /** Uses the item was created with (Accounting `max_charges`). */
  maxCharges?: number;
}

/** An owned item enriched with how many units are not equipped anywhere. */
export interface AvailableInventoryItem extends InventoryItem {
  availableQuantity: number;
}

/**
 * Equipped slots for one challenge type. Always `MAX_EQUIPPED_ITEMS_PER_CHALLENGE`
 * positions; `null` is a free slot. Each filled slot uses one unit of an item
 * from `unlockedItems`, which remains the source of truth for owned quantities.
 */
export interface EquippedItemsGroup {
  challengeType: InventoryChallengeType;
  slots: (InventoryItem | null)[];
}

/** Inventory and progress of the student inside a single course. */
export interface CourseInventory {
  courseId: string;
  courseName: string;
  level: number;
  coins: number;
  lives: number;
  maxLives: number;
  currentXp: number;
  levelXp: number;
  challengeTypes: InventoryChallengeType[];
  backpack: CourseBackpack;
  equippedItems: EquippedItemsGroup[];
  unlockedItems: InventoryItem[];
}

/** Aggregated view of a single student and all of their course inventories. */
export interface UserInventory {
  userId: string;
  name: string;
  avatarUrl?: string;
  level: number;
  coins: number;
  lives: number;
  maxLives: number;
  totalXp: number;
  courses: CourseInventory[];
}

/** Identifies one equipped slot of a course. */
export interface EquippedSlotRef {
  courseId: string;
  challengeType: InventoryChallengeType;
  slotIndex: number;
}

/** Request to equip an unlocked item into a specific free slot. */
export interface EquipItemRequest extends EquippedSlotRef {
  itemId: string;
}
