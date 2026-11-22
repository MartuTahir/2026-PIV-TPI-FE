import {
  TrucoActionType,
  TrucoSeat,
  TrucoTable,
  TrucoTableCard,
} from '../../data-access/casino-play.models';
import { TrucoMode } from '../../data-access/casino.models';
import { SpanishSuit, parseSpanishCard } from '../../ui/casino-3d';

/** Fixed length of a truco invite code (`CasinoTableEntity.INVITE_CODE_LENGTH`). */
export const TRUCO_INVITE_CODE_LENGTH = 8;

/** Cards dealt to each player at the start of every truco hand. */
export const TRUCO_HAND_SIZE = 3;

/** Relative visual slot around the table, anchored with the viewer at `'bottom'`. */
export type RelativeSeatSlot =
  'bottom' | 'top' | 'left' | 'right' | 'bottom-left' | 'top-left' | 'top-right' | 'bottom-right';

/** Seat mapped relative to the local viewer for 2D/3D rendering and roster display. */
export interface RelativeSeatInfo {
  readonly seatNo: number;
  readonly team: 0 | 1;
  /** Clockwise step offset from `viewerSeatNo` (`0` is the viewer). */
  readonly relativeIndex: number;
  readonly slot: RelativeSeatSlot;
  readonly occupied: boolean;
  readonly studentId: string | null;
  readonly isMe: boolean;
  readonly isTeammate: boolean;
}

/** One card inside a grouped trick, enriched with winning metadata. */
export interface TrucoTrickCardView {
  readonly trick: number;
  readonly seatNo: number;
  readonly team: 0 | 1;
  readonly card: string;
  readonly strength: number;
  /** True when this card has the winning strength of the trick (false on a cross-team tie/parda). */
  readonly isWinner: boolean;
}

/** One trick (`1..3`) with its played cards in order and winner/parda state. */
export interface TrucoTrickGroup {
  readonly trick: number;
  readonly cards: readonly TrucoTrickCardView[];
  readonly complete: boolean;
  readonly isParda: boolean;
  readonly winningTeam: 0 | 1 | null;
  readonly winningSeatNo: number | null;
}

/** Legal actions partitioned into UI control groups (excluding `PLAY_CARD`, handled on cards). */
export interface TrucoGroupedActions {
  readonly canPlayCard: boolean;
  readonly response: readonly TrucoActionType[];
  readonly envido: readonly TrucoActionType[];
  readonly truco: readonly TrucoActionType[];
  readonly canMazo: boolean;
  readonly hasAnyAction: boolean;
}

/** Reducer state tracking the latest truco table snapshot by optimistic `version`. */
export interface TrucoTableState {
  readonly table: TrucoTable | null;
  readonly highestVersion: number;
}

/** Validation outcome for a manually typed truco invite code. */
export type InviteCodeValidation = 'empty' | 'invalidChars' | 'tooShort' | 'valid';

/** Display-only pot math mirroring `CasinoTrucoServiceImpl` settlement rules. */
export interface TrucoPotDisplay {
  readonly playersPerTeam: number;
  readonly grossPot: number;
  readonly commission: number;
  readonly netPot: number;
  readonly perWinnerGain: number;
  readonly perWinnerTotal: number;
}

/** Team score pair oriented so the local viewer's team is always `us`. */
export interface ViewerScorePair {
  readonly us: number;
  readonly them: number;
  readonly usTeam: 0 | 1;
  readonly themTeam: 0 | 1;
}

/** Truco hierarchy matching `TrucoCard.java` `LADDER` (1 = lowest 4, 14 = 1E). */
const TRUCO_LADDER: readonly (readonly string[])[] = [
  ['4'],
  ['5'],
  ['6'],
  ['7C', '7B'],
  ['10'],
  ['11'],
  ['12'],
  ['1C', '1O'],
  ['2'],
  ['3'],
  ['7O'],
  ['7E'],
  ['1B'],
  ['1E'],
];

const RESPONSE_ORDER: readonly TrucoActionType[] = ['QUIERO', 'NO_QUIERO'];
const ENVIDO_ORDER: readonly TrucoActionType[] = ['ENVIDO', 'REAL_ENVIDO', 'FALTA_ENVIDO', 'FLOR'];
const TRUCO_ORDER: readonly TrucoActionType[] = ['TRUCO', 'RETRUCO', 'VALE_CUATRO'];

const ACTION_LABEL_KEYS: Readonly<Record<TrucoActionType, string>> = {
  PLAY_CARD: 'casino.truco.actions.playCard',
  ENVIDO: 'casino.truco.actions.envido',
  REAL_ENVIDO: 'casino.truco.actions.realEnvido',
  FALTA_ENVIDO: 'casino.truco.actions.faltaEnvido',
  FLOR: 'casino.truco.actions.flor',
  TRUCO: 'casino.truco.actions.truco',
  RETRUCO: 'casino.truco.actions.retruco',
  VALE_CUATRO: 'casino.truco.actions.valeCuatro',
  QUIERO: 'casino.truco.actions.quiero',
  NO_QUIERO: 'casino.truco.actions.noQuiero',
  MAZO: 'casino.truco.actions.mazo',
};

const CALL_BUBBLE_KEYS: Readonly<Record<TrucoActionType, string>> = {
  PLAY_CARD: 'casino.truco.actions.playCard',
  ENVIDO: 'casino.truco.calls.envido',
  REAL_ENVIDO: 'casino.truco.calls.realEnvido',
  FALTA_ENVIDO: 'casino.truco.calls.faltaEnvido',
  FLOR: 'casino.truco.calls.flor',
  TRUCO: 'casino.truco.calls.truco',
  RETRUCO: 'casino.truco.calls.retruco',
  VALE_CUATRO: 'casino.truco.calls.valeCuatro',
  QUIERO: 'casino.truco.calls.quiero',
  NO_QUIERO: 'casino.truco.calls.noQuiero',
  MAZO: 'casino.truco.calls.mazo',
};

const SUIT_KEYS: Readonly<Record<SpanishSuit, string>> = {
  E: 'casino.truco.suits.espadas',
  B: 'casino.truco.suits.bastos',
  O: 'casino.truco.suits.oros',
  C: 'casino.truco.suits.copas',
};

const SLOTS_BY_SEAT_COUNT: Readonly<Record<2 | 4 | 6, readonly RelativeSeatSlot[]>> = {
  2: ['bottom', 'top'],
  4: ['bottom', 'left', 'top', 'right'],
  6: ['bottom', 'bottom-left', 'top-left', 'top', 'top-right', 'bottom-right'],
};

/** Total seats required by a truco room mode (`ONE_VS_ONE` = 2, `TWO_VS_TWO` = 4, `THREE_VS_THREE` = 6). */
export function trucoSeatCount(mode: TrucoMode): 2 | 4 | 6 {
  switch (mode) {
    case 'ONE_VS_ONE':
      return 2;
    case 'TWO_VS_TWO':
      return 4;
    case 'THREE_VS_THREE':
      return 6;
  }
}

/** Team index matching `TrucoMatch.teamOf(seatNo)`: odd seats -> team `0`, even seats -> team `1`. */
export function teamOfSeat(seatNo: number): 0 | 1 {
  return seatNo % 2 === 0 ? 1 : 0;
}

/** Resolves the local viewer's team from `table.mySeat` (or `null` if unknown). */
export function myTeamOf(table: Pick<TrucoTable, 'mySeat' | 'seats'> | null): 0 | 1 | null {
  const mySeat = table?.mySeat;
  if (mySeat == null || mySeat < 1) return null;
  const seat = table?.seats.find(s => s.seatNo === mySeat);
  if (seat && (seat.team === 0 || seat.team === 1)) return seat.team;
  return teamOfSeat(mySeat);
}

/** Returns `{ us, them }` with the viewer's team always first. */
export function teamScoresForViewer(score: readonly number[], myTeam: 0 | 1): ViewerScorePair {
  const themTeam: 0 | 1 = myTeam === 0 ? 1 : 0;
  return {
    us: score[myTeam] ?? 0,
    them: score[themTeam] ?? 0,
    usTeam: myTeam,
    themTeam,
  };
}

/**
 * Maps seats `1..seatCount` into clockwise relative positions starting from `viewerSeatNo` at `'bottom'`.
 * Works during both `WAITING` (some seats empty) and `PLAYING` (all seats occupied).
 */
export function relativeSeatPositions(
  seatCount: 2 | 4 | 6,
  viewerSeatNo: number | null,
  occupiedSeats: readonly TrucoSeat[],
): readonly RelativeSeatInfo[] {
  const anchorSeat =
    viewerSeatNo !== null && viewerSeatNo >= 1 && viewerSeatNo <= seatCount ? viewerSeatNo : 1;
  const myTeam = teamOfSeat(anchorSeat);
  const bySeatNo = new Map(occupiedSeats.map(seat => [seat.seatNo, seat]));
  const slots = SLOTS_BY_SEAT_COUNT[seatCount];

  const result: RelativeSeatInfo[] = [];
  for (let relativeIndex = 0; relativeIndex < seatCount; relativeIndex++) {
    const seatNo = ((anchorSeat - 1 + relativeIndex) % seatCount) + 1;
    const occupied = bySeatNo.get(seatNo);
    const team =
      occupied && (occupied.team === 0 || occupied.team === 1) ? occupied.team : teamOfSeat(seatNo);
    const isMe = viewerSeatNo !== null && seatNo === viewerSeatNo;
    result.push({
      seatNo,
      team,
      relativeIndex,
      slot: slots[relativeIndex],
      occupied: occupied !== undefined,
      studentId: occupied?.studentId ?? null,
      isMe,
      isTeammate: viewerSeatNo !== null && !isMe && team === myTeam,
    });
  }

  return result;
}

/** Number of unplayed cards still held by `seatNo` in the current hand (`3 - played`). */
export function cardsRemainingForSeat(
  seatNo: number,
  tableCards: readonly TrucoTableCard[],
): number {
  let played = 0;
  for (const entry of tableCards) {
    if (entry.seatNo === seatNo) played++;
  }
  return Math.max(0, TRUCO_HAND_SIZE - played);
}

/**
 * Truco card hierarchy strength (`1..14`, higher beats lower, equal ties).
 * Mirrors `TrucoCard.java#strength()`. Returns `0` for unrecognized codes.
 */
export function trucoCardStrength(code: string): number {
  const parsed = parseSpanishCard(code);
  if (!parsed) return 0;
  const numText = String(parsed.number);
  for (let step = 0; step < TRUCO_LADDER.length; step++) {
    const tier = TRUCO_LADDER[step];
    if (tier.includes(parsed.code) || tier.includes(numText)) {
      return step + 1;
    }
  }
  return 0;
}

/**
 * Groups played `tableCards` into trick rows (`1..3`), computing each trick's winning card(s),
 * winning team, and parda (cross-team tie) state.
 */
export function groupTricks(
  tableCards: readonly TrucoTableCard[],
  seatCount: number,
): readonly TrucoTrickGroup[] {
  if (tableCards.length === 0) return [];

  const byTrick = new Map<number, TrucoTableCard[]>();
  for (const entry of tableCards) {
    const bucket = byTrick.get(entry.trick);
    if (bucket) bucket.push(entry);
    else byTrick.set(entry.trick, [entry]);
  }

  const trickNumbers = [...byTrick.keys()].sort((a, b) => a - b);
  return trickNumbers.map(trick => {
    const rawCards = byTrick.get(trick) ?? [];
    const strengths = rawCards.map(item => trucoCardStrength(item.card));
    const best = strengths.reduce((max, value) => Math.max(max, value), 0);

    const topIndices: number[] = [];
    const topTeams = new Set<0 | 1>();
    for (let i = 0; i < rawCards.length; i++) {
      if (strengths[i] === best && best > 0) {
        topIndices.push(i);
        topTeams.add(teamOfSeat(rawCards[i].seatNo));
      }
    }

    const complete = rawCards.length >= seatCount && seatCount > 0;
    const isParda = topTeams.size > 1;
    const winningSeatNo = !isParda && topIndices.length > 0 ? rawCards[topIndices[0]].seatNo : null;
    const winningTeam = !isParda && winningSeatNo !== null ? teamOfSeat(winningSeatNo) : null;

    const cards: TrucoTrickCardView[] = rawCards.map((item, idx) => ({
      trick: item.trick,
      seatNo: item.seatNo,
      team: teamOfSeat(item.seatNo),
      card: item.card,
      strength: strengths[idx],
      isWinner: !isParda && strengths[idx] === best && best > 0,
    }));

    return {
      trick,
      cards,
      complete,
      isParda,
      winningTeam,
      winningSeatNo,
    };
  });
}

/** Groups `legalActions` into Response, Envido, Truco, Play-card, and Mazo buckets in canonical order. */
export function groupLegalActions(legalActions: readonly TrucoActionType[]): TrucoGroupedActions {
  const available = new Set(legalActions);
  const response = RESPONSE_ORDER.filter(action => available.has(action));
  const envido = ENVIDO_ORDER.filter(action => available.has(action));
  const truco = TRUCO_ORDER.filter(action => available.has(action));
  const canPlayCard = available.has('PLAY_CARD');
  const canMazo = available.has('MAZO');

  return {
    canPlayCard,
    response,
    envido,
    truco,
    canMazo,
    hasAnyAction:
      canPlayCard || response.length > 0 || envido.length > 0 || truco.length > 0 || canMazo,
  };
}

/** i18n key for an action button label. */
export function trucoActionLabelKey(action: TrucoActionType): string {
  return ACTION_LABEL_KEYS[action];
}

/** i18n key for a speech-bubble call announcement ("¡Truco!", "¡Quiero retruco!", ...). */
export function trucoCallBubbleKey(action: TrucoActionType): string {
  return CALL_BUBBLE_KEYS[action];
}

/** Parses a Spanish deck code into display parts (number + i18n suit key), or `null` if invalid. */
export function spanishCardParts(code: string): {
  readonly code: string;
  readonly number: number;
  readonly suit: SpanishSuit;
  readonly suitKey: string;
} | null {
  const parsed = parseSpanishCard(code);
  if (!parsed) return null;
  return {
    code: parsed.code,
    number: parsed.number,
    suit: parsed.suit,
    suitKey: SUIT_KEYS[parsed.suit],
  };
}

/** Initial empty state for {@link reduceTrucoTable}. */
export function initialTrucoTableState(): TrucoTableState {
  return { table: null, highestVersion: -1 };
}

/**
 * Version-monotonic reducer for truco table updates arriving from HTTP responses and SSE.
 *
 * - Always accepts the first table or a table with a different `tableId`.
 * - For the same `tableId`, ignores stale updates with `version <= highestVersion` unless `force`
 *   is true (used only when an explicit refetch returns the current version).
 */
export function reduceTrucoTable(
  state: TrucoTableState,
  incoming: TrucoTable,
  options: { readonly force?: boolean } = {},
): TrucoTableState {
  if (state.table?.tableId !== incoming.tableId) {
    return { table: incoming, highestVersion: incoming.version };
  }
  if (incoming.version < state.highestVersion) {
    return state;
  }
  if (incoming.version === state.highestVersion && !options.force) {
    return state;
  }
  return { table: incoming, highestVersion: incoming.version };
}

/**
 * Normalizes a typed or pasted invite code: trims whitespace, converts to uppercase, and caps at
 * {@link TRUCO_INVITE_CODE_LENGTH} characters. Non-alphanumeric characters are preserved until
 * validation so the user gets clear feedback if they paste something invalid, except surrounding
 * spaces/hyphens which are stripped.
 */
export function normalizeInviteCode(raw: string): string {
  return raw
    .replace(/[\s-]+/g, '')
    .toUpperCase()
    .slice(0, TRUCO_INVITE_CODE_LENGTH);
}

/** Validates a normalized truco invite code (exactly 8 uppercase `A–Z0–9` characters). */
export function validateInviteCode(raw: string): InviteCodeValidation {
  const code = normalizeInviteCode(raw);
  if (code.length === 0) return 'empty';
  if (!/^[A-Z0-9]+$/.test(code)) return 'invalidChars';
  if (code.length < TRUCO_INVITE_CODE_LENGTH) return 'tooShort';
  return 'valid';
}

/**
 * Computes display-only pot numbers for the Truco end screen.
 * Mirrors `tpi-market` settlement (`casino.md` §5):
 * - `grossPot = stake * playersPerTeam` (what the losing team put in)
 * - `commission = Math.ceil(grossPot * commissionPercent / 100)`
 * - `perWinnerGain = Math.floor((grossPot - commission) / playersPerTeam)`
 */
export function computeTrucoPotDisplay(
  stake: number,
  mode: TrucoMode,
  commissionPercent: number,
): TrucoPotDisplay {
  const playersPerTeam = trucoSeatCount(mode) / 2;
  const safeStake = Math.max(0, Math.floor(stake));
  const safeCommissionPct = Math.max(0, Math.min(100, commissionPercent));
  const grossPot = safeStake * playersPerTeam;
  const commission = Math.ceil((grossPot * safeCommissionPct) / 100);
  const netPot = Math.max(0, grossPot - commission);
  const perWinnerGain = Math.floor(netPot / playersPerTeam);

  return {
    playersPerTeam,
    grossPot,
    commission,
    netPot,
    perWinnerGain,
    perWinnerTotal: safeStake + perWinnerGain,
  };
}
