import type { ArcadeTone, GenericIconName } from '@2026-p4-fe/ui';

import type { ItemArt } from './item-art';

/** Appearances supported by `generic-badge`. */
export type BadgeAppearance = 'solid' | 'outline';

/**
 * Challenges an item applies to, as Accounting reports it (`applicable_challenge_scope`).
 * A null scope means the item applies to any challenge, so it is read as `ALL`. `OTHER`
 * stands for a value this screen does not know yet, so the item is still shown and counted.
 */
export type ItemScope = 'ALL' | 'PRACTICAL_ONLY' | 'THEORETICAL_ONLY' | 'NO_EXAMS' | 'OTHER';

/**
 * How one item scope is rendered with `generic-badge`, wherever it appears. Label and
 * description are i18n keys (`accounting.scopes.<scope>.*`), translated by the views.
 */
export interface ItemScopeSection {
  scope: ItemScope;
  labelKey: string;
  tone: ArcadeTone;
  appearance: BadgeAppearance;
  descriptionKey: string;
  /**
   * `true` when Accounting does not apply this scope to any challenge yet, so an item of it
   * is never used even if equipped.
   */
  unsupported?: boolean;
}

/**
 * Item scopes in display order. Prácticos takes the red of the kit item tile marker for
 * practical items (`scope-practice`, `--accent-danger-fill`), so its badge and the marker on
 * each tile match. No other category is red, and `secondary` paints like the `primary` of
 * Teóricos in `@2026-p4-fe/ui`, while every `outline` badge is grey.
 */
export const ITEM_SCOPE_SECTIONS: readonly ItemScopeSection[] = [
  {
    scope: 'ALL',
    labelKey: 'accounting.scopes.ALL.label',
    tone: 'gold',
    appearance: 'solid',
    descriptionKey: 'accounting.scopes.ALL.description',
  },
  {
    scope: 'PRACTICAL_ONLY',
    labelKey: 'accounting.scopes.PRACTICAL_ONLY.label',
    tone: 'danger',
    appearance: 'solid',
    descriptionKey: 'accounting.scopes.PRACTICAL_ONLY.description',
  },
  {
    scope: 'THEORETICAL_ONLY',
    labelKey: 'accounting.scopes.THEORETICAL_ONLY.label',
    tone: 'primary',
    appearance: 'solid',
    descriptionKey: 'accounting.scopes.THEORETICAL_ONLY.description',
  },
  {
    scope: 'NO_EXAMS',
    labelKey: 'accounting.scopes.NO_EXAMS.label',
    tone: 'success',
    appearance: 'solid',
    descriptionKey: 'accounting.scopes.NO_EXAMS.description',
    unsupported: true,
  },
  {
    scope: 'OTHER',
    labelKey: 'accounting.scopes.OTHER.label',
    tone: 'neutral',
    appearance: 'outline',
    descriptionKey: 'accounting.scopes.OTHER.description',
  },
];

/** Items of one scope, in accounting order. */
export interface ScopedItems {
  section: ItemScopeSection;
  items: AccountingItem[];
}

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

/**
 * Units of the same catalog item, in the same state and with the same charges left, that
 * the student owns in a course. Each unit is an Accounting item instance.
 */
export interface AccountingItem {
  id: string;
  name: string;
  /** Pixel-art sprite the item is drawn with. */
  art: ItemArt;
  /**
   * What the item is, as Accounting names it (`SHIELD`, `BOOST_XP`, ...). The art is only
   * how it is drawn, so rules must read this and never the art.
   */
  kind?: string;
  /** What the item does, as Accounting names it (`ABSORB_FAILURE`, ...). */
  effect?: string;
  /** Challenges the item applies to. */
  scope: ItemScope;
  description?: string;
  /** Units grouped into this item. */
  quantity: number;
  /** Uses left before each unit is consumed (Accounting `remaining_uses`). */
  remainingUses?: number;
  /** Uses each unit was created with (Accounting `max_charges`). */
  maxCharges?: number;
  /** Accounting item instances grouped into this item, one per unit. */
  instanceIds?: string[];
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
  /** Items ready to use (`AVAILABLE`). */
  unlockedItems: AccountingItem[];
  /** Items the student equipped (`EQUIPPED`). */
  equippedItems: AccountingItem[];
  /** Items reserved by a challenge in progress (`RESERVED`); they cannot be touched. */
  reservedItems: AccountingItem[];
}

/** Kind of Market order behind a purchase in progress. */
export type PurchaseKind = 'DIRECT_PURCHASE' | 'AUCTION_BID';

/** Coins reserved by a Market order that has not finished yet (a PENDING coin hold). */
export interface PendingPurchase {
  holdId: string;
  kind: PurchaseKind;
  /** Coins reserved for the order. */
  amount: number;
  /** When the reservation runs out if the order does not finish before. */
  expiresAt: Date;
}

/** What the student has at stake in one course, from Accounting `equip-summary`. */
export interface EquipSummary {
  currentLives: number;
  /** Lives a challenge in progress holds; they come back or are lost when it closes. */
  reservedLives: number;
  equipped: AccountingItem[];
  reserved: AccountingItem[];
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
