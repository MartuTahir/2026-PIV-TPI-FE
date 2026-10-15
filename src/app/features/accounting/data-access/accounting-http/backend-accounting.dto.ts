/**
 * Backend DTOs for the Accounting microservice (`tpi-accounting`, base `/api/accounting`).
 * camelCase as the backend speaks it. Accounting returns its records as-is, without the
 * `ApiResponse<T>` envelope, so these types describe the raw response bodies.
 */

/** Balance and lives of one student account in one course (`AccountStateResponse`). */
export interface BackendAccountState {
  availableBalance: number;
  totalBalance: number;
  reservedBalance: number;
  currentLives: number;
  /** Maximum lives in this course (PAR-12), defined by Backoffice. */
  maxLives: number;
  reservedLives: number;
  totalLivesLost: number;
  isActive: boolean;
}

/** Challenges an item applies to (`ApplicableChallengeScope`). */
export type BackendChallengeScope = 'NO_EXAMS' | 'ALL' | 'PRACTICAL_ONLY' | 'THEORETICAL_ONLY';

/** Lifecycle of one item instance (`ItemStatus`). */
export type BackendItemStatus = 'AVAILABLE' | 'EQUIPPED' | 'RESERVED' | 'CONSUMED';

/**
 * One owned item instance (`InventoryItemResponse`). Each purchased unit is its own row.
 * `itemType` is an open catalog value such as `SHIELD`, `BOOST_XP`, `LIFE` or `LOOT_CHEST`.
 */
export interface BackendInventoryItem {
  itemInstanceId: string;
  itemName: string;
  itemType: string;
  status: BackendItemStatus;
  createdDatetime: string;
  // Sent by Accounting since tpi-accounting#173; optional so readers written before stay valid.
  /** Id of the item in the Mercado catalog. */
  catalogItemId?: string;
  /** What the item does, e.g. `ABSORB_FAILURE`; open catalog value. */
  itemEffect?: string | null;
  /** Challenges the item applies to; `null` when Accounting does not know it. */
  applicableChallengeScope?: BackendChallengeScope | null;
  /** Uses each instance was created with. */
  maxCharges?: number;
  /** Uses left before the instance is consumed. */
  remainingUses?: number;
}

/** Inventory of one student in one course (`InventoryResponse`). */
export interface BackendInventory {
  items: BackendInventoryItem[];
}

/**
 * One item instance of the equipment summary (`EquipSummaryItem`): the same fields as the
 * inventory, without the creation date.
 */
export type BackendEquipSummaryItem = Omit<BackendInventoryItem, 'createdDatetime'>;

/**
 * Lives and items of a student, as Roadmap reads them (`EquipSummaryResponse`). It stays in
 * camelCase on the wire until Roadmap accepts snake_case. The response also carries the
 * balance, which the screen reads from `/me` instead.
 */
export interface BackendEquipSummary {
  currentLives: number;
  reservedLives: number;
  /** Every item instance of the account, in any state. */
  items: BackendEquipSummaryItem[];
}

/** Body of the equipment selection (`EquipSelectionRequest`): every instance to end up EQUIPPED. */
export interface BackendEquipSelectionRequest {
  itemInstanceIds: string[];
}

/** Why an instance of the selection could not be equipped (`ItemRejectionReason`). */
export type BackendItemRejectionReason = 'ITEM_NOT_AVAILABLE' | 'ITEM_NOT_OWNED_BY_STUDENT';

/**
 * Answer to the equipment selection (`EquipSelectionResponse`): `equipped` is the set the account
 * ended in, `unequipped` what this request turned off and `rejected` what could not be equipped.
 */
export interface BackendEquipSelectionResponse {
  equipped: string[];
  unequipped: string[];
  rejected: { itemInstanceId: string; reason: BackendItemRejectionReason }[];
}

/** Page envelope shared by every Accounting history endpoint (zero-based `page`). */
export interface BackendHistoryPage<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Kinds of coins movement (`CoinMovementType`). */
export type BackendCoinMovementType =
  'CHALLENGE_CREDIT' | 'DIRECT_PURCHASE_DEBIT' | 'AUCTION_WIN_DEBIT' | 'COINS_REVERSAL';

/** One immutable coins ledger entry (`LedgerEntryView`). */
export interface BackendCoinsMovement {
  id: string;
  /** Signed coin delta: positive for credits, negative for debits (assumed by UI totals). */
  amount: number;
  balanceAfter: number;
  movementType: BackendCoinMovementType;
  sourceReferenceId: string | null;
  description: string | null;
  createdDatetime: string;
  reversionOfId: string | null;
  reversedByEntryId: string | null;
}

/** Kinds of lives movement (`LifeMovementType`). */
export type BackendLifeMovementType =
  | 'INITIAL_CREDIT'
  | 'CHALLENGE_DEDUCT'
  | 'CHALLENGE_RECOVERY_CREDIT'
  | 'LIFE_PURCHASE_CREDIT'
  | 'LIFE_REVERSAL';

/** One immutable lives ledger entry (`LivesLedgerEntryView`). */
export interface BackendLivesMovement {
  id: string;
  /** Signed lives delta: positive for credits/recovery, negative for deductions (assumed by UI totals). */
  quantity: number;
  livesAfter: number;
  movementType: BackendLifeMovementType;
  sourceReferenceId: string | null;
  description: string | null;
  createdDatetime: string;
  reversionOfId: string | null;
  reversedByEntryId: string | null;
}

/** Item history row, ADMIN only (`ItemHistoryEntryResponse`). */
export interface BackendItemHistoryEntry {
  itemInstanceId: string;
  itemName: string;
  itemType: string;
  status: BackendItemStatus;
  orderId: string;
  consumedChallengeId: string | null;
  consumedDatetime: string | null;
  createdDatetime: string;
}

/** Kind of Market order a coin hold backs (`HoldOrderType`). */
export type BackendHoldOrderType = 'DIRECT_PURCHASE' | 'AUCTION_BID';

/** One PENDING coin hold of the student (`ActiveCoinHoldView`). */
export interface BackendActiveCoinHold {
  holdId: string;
  orderId: string;
  orderType: BackendHoldOrderType;
  /** Coins held. */
  amount: number;
  /** When the reservation expires, ISO-8601 UTC. */
  expiresAt: string;
}

/** PENDING coin holds of the student, soonest expiration first (`ActiveCoinHoldsResponse`). */
export interface BackendActiveCoinHolds {
  activeHolds: BackendActiveCoinHold[];
}

/**
 * Body of the equipment selection (`EquipSelectionRequest`): the complete selection, so what
 * is listed ends up EQUIPPED and what is equipped and not listed is unequipped. At most 50 ids.
 */
export interface BackendEquipSelectionRequest {
  itemInstanceIds: string[];
}

/** Why one selected instance could not be equipped (`ItemRejectionReason`). */
export type BackendItemRejectionReason = 'ITEM_NOT_AVAILABLE' | 'ITEM_NOT_OWNED_BY_STUDENT';

/** One selected instance that could not be equipped (`RejectedItemView`). */
export interface BackendRejectedItem {
  itemInstanceId: string;
  reason: BackendItemRejectionReason;
}

/** Result of confirming a selection (`EquipSelectionResponse`). */
export interface BackendEquipSelection {
  /** Every instance that is EQUIPPED now, not only what this request turned on. */
  equipped: string[];
  /** Instances this request unequipped. */
  unequipped: string[];
  /** Selected instances that could not be equipped. */
  rejected: BackendRejectedItem[];
}
