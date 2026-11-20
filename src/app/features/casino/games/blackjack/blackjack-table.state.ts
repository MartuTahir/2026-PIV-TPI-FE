import { extractMarketSlug } from '../../../marketplace/data-access/market-api-error';
import { I18nPort } from '../../../../core/i18n';
import { casinoErrorText } from '../../data-access/casino-errors';
import {
  BlackjackAction,
  BlackjackHand,
  BlackjackHandOutcome,
  BlackjackSeat,
  BlackjackSeatView,
  BlackjackSettledHand,
  BlackjackSettledRound,
  BlackjackSettledSeat,
  BlackjackTable,
  CasinoTablePhase,
} from '../../data-access/casino-play.models';
import { BlackjackConfig } from '../../data-access/casino.models';
import { STANDARD_CHIP_DENOMINATIONS, blackjackTotal, parseFrenchCard } from '../../ui/casino-3d';

/** Canonical display order for legal blackjack actions (backend returns an unordered Set). */
export const BLACKJACK_ACTION_ORDER: readonly BlackjackAction[] = [
  'HIT',
  'STAND',
  'DOUBLE',
  'SPLIT',
  'INSURANCE',
];

/** Keyboard shortcut key (uppercase) mapped to each blackjack action. */
export const BLACKJACK_ACTION_SHORTCUTS: Readonly<Record<BlackjackAction, string>> = {
  HIT: 'H',
  STAND: 'S',
  DOUBLE: 'D',
  SPLIT: 'P',
  INSURANCE: 'I',
};

const SHORTCUT_TO_ACTION: Readonly<Record<string, BlackjackAction>> = {
  h: 'HIT',
  s: 'STAND',
  d: 'DOUBLE',
  p: 'SPLIT',
  i: 'INSURANCE',
};

/** Student-friendly error keys under `casino.blackjack.errors.*`. */
const BLACKJACK_ERROR_KEYS: Readonly<Record<string, string>> = {
  'casino-bank-insufficient': 'bankInsufficient',
  'casino-bet-out-of-limits': 'betOutOfLimits',
  'casino-limit-reached': 'limitReached',
  'casino-table-state-conflict': 'tableStateConflict',
};

/** Validation failure reason for a blackjack bet draft or saved play. */
export type BlackjackBetErrorReason =
  'invalidAmount' | 'belowMinBet' | 'aboveMaxBet' | 'insufficientChips';

export interface BlackjackBetValidation {
  readonly ok: boolean;
  readonly reason?: BlackjackBetErrorReason;
}

/** State tracked by the blackjack table reducer. */
export interface BlackjackReducerState {
  readonly table: BlackjackTable | null;
  /** Latest `lastRound.roundId` already observed (prevents replaying historical rounds on join). */
  readonly seenRoundId: number | null;
  /** Newly settled round detected on the latest transition, or `null` when none just arrived. */
  readonly newlySettled: BlackjackSettledRound | null;
}

/** Display model for one hand at a seat (active round or settled round). */
export interface BlackjackHandDisplay {
  readonly handIndex: number;
  readonly cards: readonly string[];
  readonly bet: number;
  readonly totalLabel: string;
  readonly isSoft: boolean;
  readonly isBust: boolean;
  readonly isBlackjack: boolean;
  readonly fromSplit: boolean;
  readonly doubled: boolean;
  readonly done: boolean;
  readonly isActiveHand: boolean;
  readonly outcome: BlackjackHandOutcome | null;
  readonly returned: number | null;
}

/** Display model for one seat around the blackjack table (occupied or empty). */
export interface BlackjackSeatDisplay {
  readonly seatNo: number;
  readonly occupied: boolean;
  readonly studentId: string | null;
  readonly isMe: boolean;
  readonly leaving: boolean;
  readonly hasBet: boolean;
  readonly betAmount: number;
  readonly insurance: number;
  readonly isCurrentTurn: boolean;
  readonly abandoned: boolean;
  readonly voided: boolean;
  readonly hands: readonly BlackjackHandDisplay[];
  readonly net: number | null;
}

/** Display model for the dealer hand. */
export interface BlackjackDealerDisplay {
  readonly cards: readonly string[];
  readonly hasHoleCard: boolean;
  readonly totalLabel: string;
  readonly isBust: boolean;
  readonly isBlackjack: boolean;
}

/** Initial empty reducer state before sitting at a table. */
export const INITIAL_BLACKJACK_STATE: BlackjackReducerState = {
  table: null,
  seenRoundId: null,
  newlySettled: null,
};

/**
 * Accepts a new table snapshot only when it belongs to a different table or carries a strictly
 * higher `version` than the currently stored snapshot (protects against out-of-order HTTP/SSE).
 */
export function applyTableSnapshot(
  prev: BlackjackTable | null,
  incoming: BlackjackTable,
): BlackjackTable {
  if (prev !== null && prev.tableId === incoming.tableId && incoming.version <= prev.version) {
    return prev;
  }
  return incoming;
}

/**
 * Pure reducer step for incoming blackjack table snapshots (from `sit`, `GET`, `bet`, `act`,
 * `leave`, or SSE `table` events).
 *
 * - Keeps the latest snapshot by highest `version`.
 * - On the very first snapshot of a table (`prev.table === null`), records any pre-existing
 *   `lastRound.roundId` in `seenRoundId` without triggering a fresh settlement animation.
 * - On subsequent snapshots, emits `newlySettled` whenever a new `lastRound.roundId` arrives.
 */
export function reduceBlackjackTable(
  state: BlackjackReducerState,
  incoming: BlackjackTable,
): BlackjackReducerState {
  const nextTable = applyTableSnapshot(state.table, incoming);
  if (nextTable === state.table) {
    return { ...state, newlySettled: null };
  }

  const incomingRoundId = nextTable.lastRound?.roundId ?? null;
  const isFirstSnapshot = state.table?.tableId !== nextTable.tableId;

  if (isFirstSnapshot) {
    return {
      table: nextTable,
      seenRoundId: incomingRoundId,
      newlySettled: null,
    };
  }

  const newlySettled = detectNewSettledRound(state.seenRoundId, nextTable);
  return {
    table: nextTable,
    seenRoundId: newlySettled ? newlySettled.roundId : state.seenRoundId,
    newlySettled,
  };
}

/**
 * Detects whether `table.lastRound` is a newly settled round compared to `seenRoundId`.
 */
export function detectNewSettledRound(
  seenRoundId: number | null,
  table: BlackjackTable | null,
): BlackjackSettledRound | null {
  if (!table?.lastRound) return null;
  if (seenRoundId !== null && table.lastRound.roundId === seenRoundId) return null;
  return table.lastRound;
}

/** Finds the current user's seat on the table by `studentId`. */
export function findMySeat(
  table: BlackjackTable | null,
  currentUserId: string | null,
): BlackjackSeat | null {
  if (!table || !currentUserId) return null;
  return table.seats.find(seat => seat.studentId === currentUserId) ?? null;
}

/** Finds the current user's round participation entry (if they bet in the active round). */
export function findMyRoundSeat(
  table: BlackjackTable | null,
  currentUserId: string | null,
): BlackjackSeatView | null {
  if (!table?.round || !currentUserId) return null;
  return table.round.seats.find(seat => seat.studentId === currentUserId) ?? null;
}

/** Finds the current user's settled result inside `lastRound`. */
export function findMySettledSeat(
  settled: BlackjackSettledRound | null,
  currentUserId: string | null,
): BlackjackSettledSeat | null {
  if (!settled || !currentUserId) return null;
  return settled.seats.find(seat => seat.studentId === currentUserId) ?? null;
}

/** Sorts the backend's unordered `legalActions` set into the canonical UI button order. */
export function orderLegalActions(
  actions: readonly BlackjackAction[] | null | undefined,
): readonly BlackjackAction[] {
  if (!actions || actions.length === 0) return [];
  const present = new Set(actions);
  return BLACKJACK_ACTION_ORDER.filter(action => present.has(action));
}

/** True when the round is in `PLAYING`, it is the current user's turn, and legal actions exist. */
export function isMyTurn(table: BlackjackTable | null, currentUserId: string | null): boolean {
  if (table?.phase !== 'PLAYING' || !table.round) return false;
  const mySeat = findMySeat(table, currentUserId);
  if (!mySeat) return false;
  return table.round.currentSeat === mySeat.seatNo && table.legalActions.length > 0;
}

/** Returns the seat number currently acting during `PLAYING`, or `null`. */
export function currentTurnSeatNo(table: BlackjackTable | null): number | null {
  if (table?.phase !== 'PLAYING') return null;
  return table.round?.currentSeat ?? null;
}

/** True when the current user has an active hand in play (leaving will stand it automatically). */
export function hasHandInPlay(table: BlackjackTable | null, currentUserId: string | null): boolean {
  if (table?.phase !== 'PLAYING') return false;
  const mySeat = findMySeat(table, currentUserId);
  if (!mySeat || mySeat.leaving) return false;
  const roundSeat = findMyRoundSeat(table, currentUserId);
  if (!roundSeat || roundSeat.voided || roundSeat.abandoned) return false;
  return roundSeat.hands.length > 0;
}

/** True when the current user is seated, hasn't bet yet in this round, and the table accepts bets. */
export function canPlaceBet(
  table: BlackjackTable | null,
  currentUserId: string | null,
  roomClosed: boolean,
  chips: number,
  minBet: number,
): boolean {
  if (!table || roomClosed || chips < minBet) return false;
  if (table.phase !== 'WAITING' && table.phase !== 'BETTING') return false;
  const mySeat = findMySeat(table, currentUserId);
  if (!mySeat || mySeat.leaving) return false;
  return findMyRoundSeat(table, currentUserId) === null;
}

/** Returns the index of the first unfinished hand in a seat, or `-1` when all are done. */
export function activeHandIndexOf(hands: readonly BlackjackHand[]): number {
  return hands.findIndex(hand => !hand.done);
}

/**
 * Formats a blackjack hand total for display, showing soft totals below 21 as `"7/17"`
 * (hard/soft), and natural or hard totals as a single number (`"21"`, `"18"`).
 */
export function formatBlackjackTotal(cards: readonly string[]): string {
  if (cards.length === 0) return '0';
  const result = blackjackTotal(cards);
  if (result.soft && result.total < 21) {
    return `${result.total - 10}/${result.total}`;
  }
  return String(result.total);
}

/**
 * Returns the standard casino chip denominations usable for a room's `[minBet, maxBet]` limits.
 */
export function availableChipDenominations(minBet: number, maxBet: number): readonly number[] {
  const safeMax = Math.max(1, Math.floor(maxBet));
  const safeMin = Math.max(1, Math.floor(minBet));
  const standard = STANDARD_CHIP_DENOMINATIONS.filter(denom => denom <= safeMax);
  if (standard.length > 0) return standard;
  return [Math.min(safeMin, safeMax)];
}

/** Validates a blackjack bet amount against room limits and the student's available chips. */
export function validateBlackjackBet(
  amount: number,
  config: Pick<BlackjackConfig, 'minBet' | 'maxBet'>,
  chips: number,
): BlackjackBetValidation {
  if (!Number.isInteger(amount) || amount <= 0) {
    return { ok: false, reason: 'invalidAmount' };
  }
  if (amount < config.minBet) {
    return { ok: false, reason: 'belowMinBet' };
  }
  if (amount > config.maxBet) {
    return { ok: false, reason: 'aboveMaxBet' };
  }
  if (amount > chips) {
    return { ok: false, reason: 'insufficientChips' };
  }
  return { ok: true };
}

/**
 * Maps a keyboard key (`H`, `S`, `D`, `P`, `I`, case-insensitive) to its `BlackjackAction`
 * if and only if that action is present in `legalActions`.
 */
export function mapBlackjackShortcut(
  key: string,
  legalActions: readonly BlackjackAction[],
): BlackjackAction | null {
  const action = SHORTCUT_TO_ACTION[key.toLowerCase()];
  if (!action) return null;
  return legalActions.includes(action) ? action : null;
}

/** True when a conflict error should trigger a silent table refetch instead of an error banner. */
export function isSilentTurnConflict(error: unknown): boolean {
  const slug = extractMarketSlug(error);
  return slug === 'casino-version-conflict' || slug === 'casino-not-your-turn';
}

/** Returns student-friendly inline error copy for blackjack commands. */
export function blackjackErrorText(i18n: I18nPort, error: unknown): string {
  const slug = extractMarketSlug(error);
  if (slug && BLACKJACK_ERROR_KEYS[slug]) {
    return i18n.t(`casino.blackjack.errors.${BLACKJACK_ERROR_KEYS[slug]}`);
  }
  return casinoErrorText(i18n, error);
}

/** Builds the dealer display model for either the active round or the last settled round. */
export function buildDealerDisplay(
  table: BlackjackTable | null,
  settledPreview: BlackjackSettledRound | null,
): BlackjackDealerDisplay {
  const phase: CasinoTablePhase | null = table?.phase ?? null;
  if (phase === 'PLAYING' && table?.round) {
    const cards = table.round.dealerCards;
    const total = blackjackTotal(cards);
    return {
      cards,
      hasHoleCard: cards.length > 0,
      totalLabel: formatBlackjackTotal(cards),
      isBust: total.bust,
      isBlackjack: false,
    };
  }
  if (settledPreview) {
    const cards = settledPreview.dealerCards;
    const total = blackjackTotal(cards);
    return {
      cards,
      hasHoleCard: false,
      totalLabel: String(settledPreview.dealerTotal),
      isBust: total.bust,
      isBlackjack: total.blackjack,
    };
  }
  return {
    cards: [],
    hasHoleCard: false,
    totalLabel: '0',
    isBust: false,
    isBlackjack: false,
  };
}

/**
 * Builds seat display models for every seat `1..seatCount` around the table, combining seated
 * players, active round hands/bets, and settled outcomes when in `WAITING` / `BETTING`.
 */
export function buildSeatDisplays(
  table: BlackjackTable | null,
  seatCount: number,
  currentUserId: string | null,
  settledPreview: BlackjackSettledRound | null,
): readonly BlackjackSeatDisplay[] {
  const count = Math.max(1, Math.min(5, Math.floor(seatCount)));
  const seatsByNo = new Map<number, BlackjackSeat>();
  for (const seat of table?.seats ?? []) {
    seatsByNo.set(seat.seatNo, seat);
  }

  const roundSeatsByNo = new Map<number, BlackjackSeatView>();
  for (const rSeat of table?.round?.seats ?? []) {
    roundSeatsByNo.set(rSeat.seatNo, rSeat);
  }

  const settledByNo = new Map<number, BlackjackSettledSeat>();
  if (table?.phase !== 'PLAYING' && settledPreview) {
    for (const sSeat of settledPreview.seats) {
      settledByNo.set(sSeat.seatNo, sSeat);
    }
  }

  const currentTurn = currentTurnSeatNo(table);
  const result: BlackjackSeatDisplay[] = [];

  for (let seatNo = 1; seatNo <= count; seatNo++) {
    const seated = seatsByNo.get(seatNo) ?? null;
    const roundSeat = roundSeatsByNo.get(seatNo) ?? null;
    const settledSeat = settledByNo.get(seatNo) ?? null;
    const studentId = seated?.studentId ?? roundSeat?.studentId ?? settledSeat?.studentId ?? null;
    const isMe = currentUserId !== null && studentId === currentUserId;
    const isTurn = currentTurn === seatNo;

    let hands: BlackjackHandDisplay[] = [];
    if (roundSeat && roundSeat.hands.length > 0) {
      const activeIdx = isTurn ? activeHandIndexOf(roundSeat.hands) : -1;
      hands = roundSeat.hands.map((hand, idx) =>
        mapActiveHand(hand, idx, isTurn && idx === activeIdx),
      );
    } else if (settledSeat && !roundSeat) {
      hands = settledSeat.hands.map((hand, idx) => mapSettledHand(hand, idx));
    }

    result.push({
      seatNo,
      occupied: seated !== null,
      studentId,
      isMe,
      leaving: seated?.leaving ?? false,
      hasBet: roundSeat !== null && roundSeat.bet > 0,
      betAmount: roundSeat?.bet ?? 0,
      insurance: roundSeat?.insurance ?? settledSeat?.insurance ?? 0,
      isCurrentTurn: isTurn,
      abandoned: roundSeat?.abandoned ?? settledSeat?.abandoned ?? false,
      voided: roundSeat?.voided ?? settledSeat?.voided ?? false,
      hands,
      net: settledSeat && !roundSeat ? settledSeat.net : null,
    });
  }

  return result;
}

/** Formats a French card code (`"AS"`, `"TD"`, `"7H"`) into symbol + rank + red/black flag. */
export interface CardBadgeModel {
  readonly code: string;
  readonly rank: string;
  readonly suitSymbol: string;
  readonly suitKey: 'spades' | 'hearts' | 'diamonds' | 'clubs';
  readonly isRed: boolean;
}

const SUIT_SYMBOLS: Readonly<Record<string, { symbol: string; key: CardBadgeModel['suitKey'] }>> = {
  S: { symbol: '♠', key: 'spades' },
  H: { symbol: '♥', key: 'hearts' },
  D: { symbol: '♦', key: 'diamonds' },
  C: { symbol: '♣', key: 'clubs' },
};

/** Parses a card code into visual badge data for the 2D table & DOM hand readouts. */
export function cardBadgeModel(code: string): CardBadgeModel {
  const parsed = parseFrenchCard(code);
  if (!parsed) {
    return { code, rank: code, suitSymbol: '', suitKey: 'spades', isRed: false };
  }
  const suitInfo = SUIT_SYMBOLS[parsed.suit];
  return {
    code: parsed.code,
    rank: parsed.displayRank,
    suitSymbol: suitInfo.symbol,
    suitKey: suitInfo.key,
    isRed: parsed.color === 'red',
  };
}

function mapActiveHand(
  hand: BlackjackHand,
  handIndex: number,
  isActiveHand: boolean,
): BlackjackHandDisplay {
  const total = blackjackTotal(hand.cards);
  return {
    handIndex,
    cards: hand.cards,
    bet: hand.bet,
    totalLabel: formatBlackjackTotal(hand.cards),
    isSoft: total.soft,
    isBust: total.bust,
    isBlackjack: total.blackjack && !hand.fromSplit,
    fromSplit: hand.fromSplit,
    doubled: hand.doubled,
    done: hand.done,
    isActiveHand,
    outcome: null,
    returned: null,
  };
}

function mapSettledHand(hand: BlackjackSettledHand, handIndex: number): BlackjackHandDisplay {
  const total = blackjackTotal(hand.cards);
  return {
    handIndex,
    cards: hand.cards,
    bet: hand.bet,
    totalLabel: formatBlackjackTotal(hand.cards),
    isSoft: total.soft,
    isBust: total.bust,
    isBlackjack: hand.outcome === 'BLACKJACK',
    fromSplit: false,
    doubled: false,
    done: true,
    isActiveHand: false,
    outcome: hand.outcome,
    returned: hand.return,
  };
}
