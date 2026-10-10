import type { ArcadeTone, GenericIconName } from '@2026-p4-fe/ui';

/** Maximum number of items a student can equip for a single challenge type. */
export const MAX_EQUIPPED_ITEMS_PER_CHALLENGE = 3;

/** Challenge categories items can be equipped for. */
export type AccountingChallengeType = 'practical' | 'theoretical' | 'llm';

/** Appearances supported by `generic-badge`. */
export type BadgeAppearance = 'solid' | 'outline';

/**
 * Single source of truth for how each challenge type is rendered with
 * `generic-badge`, wherever it appears. Practical uses `secondary`, never
 * `danger`: a content category must not look like an error or risk state.
 * `secondary` still paints like `primary` in `@2026-p4-fe/ui` 0.7.1, so it is
 * told apart from Teóricos by its `outline` appearance instead of its color.
 */
export const CHALLENGE_TYPE_META: Record<
  AccountingChallengeType,
  { label: string; tone: ArcadeTone; appearance: BadgeAppearance }
> = {
  practical: { label: 'Prácticos', tone: 'secondary', appearance: 'outline' },
  theoretical: { label: 'Teóricos', tone: 'primary', appearance: 'solid' },
  llm: { label: 'LLM', tone: 'success', appearance: 'solid' },
};

/**
 * Compatibility of an item: `general` items fit any challenge type; the rest
 * only fit the challenge type with the same name. It is not an equip target.
 */
export type AccountingItemType = 'general' | AccountingChallengeType;

/** How one group of the "Disponibles" section is rendered. */
export interface AvailableSection {
  type: AccountingItemType;
  label: string;
  tone: ArcadeTone;
  appearance: BadgeAppearance;
  description: string;
}

/** Groups of the "Disponibles" section, in display order. */
export const AVAILABLE_SECTIONS: readonly AvailableSection[] = [
  {
    type: 'general',
    label: 'Generales',
    tone: 'gold',
    appearance: 'solid',
    description: 'Se pueden equipar en cualquier categoría',
  },
  ...(Object.keys(CHALLENGE_TYPE_META) as AccountingChallengeType[]).map(type => ({
    type,
    ...CHALLENGE_TYPE_META[type],
    description: `Solo para ${CHALLENGE_TYPE_META[type].label}`,
  })),
];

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
export interface AccountingItem {
  id: string;
  name: string;
  icon: GenericIconName;
  /**
   * What the item is for, as Accounting names it (`LIFE`, `SHIELD`, ...). The icon is only how it is
   * drawn, so rules such as "how many life potions" must read this and never the icon.
   */
  kind?: string;
  /** Which challenge types the item can be equipped for (see `canEquipItem`). */
  type: AccountingItemType;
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
  /** Accounting item instances grouped into this item, one per owned unit. */
  instanceIds?: string[];
}

/** An owned item enriched with how many units are not equipped anywhere. */
export interface AvailableAccountingItem extends AccountingItem {
  availableQuantity: number;
}

/**
 * Equipped slots for one challenge type. Always `MAX_EQUIPPED_ITEMS_PER_CHALLENGE`
 * positions; `null` is a free slot. Each filled slot uses one unit of an item
 * from `unlockedItems`, which remains the source of truth for owned quantities.
 */
export interface EquippedItemsGroup {
  challengeType: AccountingChallengeType;
  slots: (AccountingItem | null)[];
}

/**
 * One course the student is enrolled in, as Course lists it: `courseId` is the cohort id
 * Accounting and Roadmap use. The backpack is derived from the course, since no service
 * defines it.
 */
export interface CourseRef {
  courseId: string;
  courseName: string;
  backpack: CourseBackpack;
}

/** Accounting and progress of the student inside a single course. */
export interface CourseAccounting extends CourseRef {
  level: number;
  coins: number;
  lives: number;
  maxLives: number;
  /** XP the student has accumulated in this course (Roadmap `xpTotal`). */
  totalXp: number;
  /** XP inside the current level, drawn by the XP bar. */
  currentXp: number;
  /** XP the current level requires. */
  levelXp: number;
  /**
   * `true` when Roadmap did not answer: level and XP are then not known and must not be
   * shown as if they were.
   */
  xpUnavailable?: boolean;
  challengeTypes: AccountingChallengeType[];
  equippedItems: EquippedItemsGroup[];
  unlockedItems: AccountingItem[];
}

/** Balance and lives of the student in one course, from Accounting `/me`. */
export interface CourseBalance {
  courseId: string;
  courseName: string;
  coins: number;
  lives: number;
  maxLives: number;
}

/**
 * Balances of the signed-in student across their courses. A course whose account could
 * not be read is left out, so a reader never sees an invented balance.
 */
export interface UserAccounting {
  userId: string;
  courses: CourseBalance[];
}

/** Identifies one equipped slot of a course. */
export interface EquippedSlotRef {
  courseId: string;
  challengeType: AccountingChallengeType;
  slotIndex: number;
}

/** Request to equip an unlocked item into a specific free slot. */
export interface EquipItemRequest extends EquippedSlotRef {
  itemId: string;
}
