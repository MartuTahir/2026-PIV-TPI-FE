import { RouletteBetType } from './casino.models';

/** Lifecycle of a student casino session with chips (tpi-market `CasinoSessionStatus`). */
export type CasinoSessionStatus =
  | 'PENDING_HOLD'
  | 'PENDING_DEBIT'
  | 'ACTIVE'
  | 'PAYOUT_PENDING'
  | 'PAYOUT_FAILED'
  | 'CLOSED'
  | 'REJECTED';

/** Why a casino session ended (tpi-market `CasinoSessionCloseReason`). */
export type CasinoSessionCloseReason =
  'CASH_OUT' | 'BUSTED' | 'IDLE' | 'ROOM_PAUSED' | 'UNENROLLED' | 'COURSE_ARCHIVED';

/** Casino session of a student, camelCase mirror of `CasinoSessionResponseDto`. */
export interface CasinoSession {
  readonly sessionId: number;
  readonly externalId: string;
  readonly courseId: string;
  readonly roomId: number;
  readonly status: CasinoSessionStatus;
  readonly buyIn: number;
  readonly chips: number;
  readonly closeReason: CasinoSessionCloseReason | null;
  readonly payoutAmount: number | null;
  readonly lastActivityAt: string | null;
  readonly createdAt: string;
  readonly closedAt: string | null;
}

/** True while a session is waiting on Accounting for a hold, debit or payout credit. */
export function isPendingSessionStatus(status: CasinoSessionStatus): boolean {
  return status === 'PENDING_HOLD' || status === 'PENDING_DEBIT' || status === 'PAYOUT_PENDING';
}

/** True when a session is still open in its room and should be resumed by the play page. */
export function isOpenSessionStatus(status: CasinoSessionStatus): boolean {
  return status === 'ACTIVE' || isPendingSessionStatus(status);
}

/** Color of a roulette pocket (tpi-market `RouletteSpinResult.Color`). */
export type RouletteColor = 'GREEN' | 'RED' | 'BLACK';

/** One roulette bet placed by the student (`RouletteSpinRequestDto.BetDto`). */
export interface RouletteBetDraft {
  readonly type: RouletteBetType;
  /** Number 0-36 for `STRAIGHT`, 1-3 for `DOZEN`/`COLUMN`, absent for simple bets. */
  readonly selection?: number | null;
  readonly amount: number;
}

/** Result of one bet inside a roulette spin (`RouletteSpinResponseDto.BetResultDto`). */
export interface RouletteBetResult {
  readonly type: RouletteBetType;
  readonly selection: number | null;
  readonly amount: number;
  readonly won: boolean;
  /** Stake plus win when won; zero when lost. */
  readonly returned: number;
}

/** Outcome of a roulette spin (`RouletteSpinResponseDto`). */
export interface RouletteSpinResult {
  readonly roundId: number;
  readonly number: number;
  readonly color: RouletteColor;
  readonly bets: readonly RouletteBetResult[];
  readonly chips: number;
  readonly sessionStatus: CasinoSessionStatus;
}

/** Phase of a multiplayer casino table (`CasinoTablePhase`). */
export type CasinoTablePhase = 'WAITING' | 'BETTING' | 'PLAYING';

/** Action a seated blackjack player may take on their turn (`BlackjackAction`). */
export type BlackjackAction = 'HIT' | 'STAND' | 'DOUBLE' | 'SPLIT' | 'INSURANCE';

/** Settlement outcome of one blackjack hand (`BlackjackHandOutcome`). */
export type BlackjackHandOutcome = 'WIN' | 'LOSE' | 'PUSH' | 'BLACKJACK' | 'BUST';

/** Occupied seat at a blackjack table (`BlackjackSeatDto`). */
export interface BlackjackSeat {
  readonly seatNo: number;
  readonly studentId: string;
  readonly leaving: boolean;
}

/** One hand of a blackjack seat in play (`BlackjackHand`). */
export interface BlackjackHand {
  /** Cards as rank+suit codes (`"AS"`, `"TD"`, `"7H"`). */
  readonly cards: readonly string[];
  readonly bet: number;
  readonly fromSplit: boolean;
  readonly doubled: boolean;
  readonly done: boolean;
}

/** Public view of a seat participating in the current blackjack round (`BlackjackRound.SeatView`). */
export interface BlackjackSeatView {
  readonly seatNo: number;
  readonly studentId: string;
  readonly bet: number;
  readonly insurance: number;
  readonly abandoned: boolean;
  readonly voided: boolean;
  readonly hands: readonly BlackjackHand[];
}

/** Public state of a blackjack round in play (`BlackjackRound.PublicView`). */
export interface BlackjackRoundView {
  readonly phase: string;
  readonly currentSeat: number | null;
  /** Face-up dealer cards only (never includes the hole card until settled). */
  readonly dealerCards: readonly string[];
  readonly seats: readonly BlackjackSeatView[];
}

/** One settled hand inside `BlackjackSettledSeat` (`SettledRound.SettledHand`). */
export interface BlackjackSettledHand {
  readonly cards: readonly string[];
  readonly bet: number;
  readonly outcome: BlackjackHandOutcome | null;
  /** Wire key `return` stays `return` after `snakeToCamel` conversion. */
  readonly return: number;
}

/** One settled seat inside `BlackjackSettledRound` (`SettledRound.SettledSeat`). */
export interface BlackjackSettledSeat {
  readonly seatNo: number;
  readonly studentId: string;
  readonly abandoned: boolean;
  readonly voided: boolean;
  readonly insurance: number;
  readonly insuranceReturn: number;
  readonly totalStake: number;
  readonly totalReturn: number;
  readonly net: number;
  readonly hands: readonly BlackjackSettledHand[];
}

/** Result of the last settled blackjack round (`SettledRound`). */
export interface BlackjackSettledRound {
  readonly roundId: number;
  readonly settledAt: string;
  readonly dealerCards: readonly string[];
  readonly dealerTotal: number;
  readonly seats: readonly BlackjackSettledSeat[];
}

/** Blackjack table as players see it (`BlackjackTableDto`). */
export interface BlackjackTable {
  readonly tableId: number;
  readonly roomId: number;
  readonly phase: CasinoTablePhase;
  readonly phaseDeadline: string | null;
  readonly version: number;
  readonly seats: readonly BlackjackSeat[];
  readonly round: BlackjackRoundView | null;
  readonly legalActions: readonly BlackjackAction[];
  readonly lastRound: BlackjackSettledRound | null;
}

/** Moves available during a truco hand (`TrucoActionType`). */
export type TrucoActionType =
  | 'PLAY_CARD'
  | 'ENVIDO'
  | 'REAL_ENVIDO'
  | 'FALTA_ENVIDO'
  | 'FLOR'
  | 'TRUCO'
  | 'RETRUCO'
  | 'VALE_CUATRO'
  | 'QUIERO'
  | 'NO_QUIERO'
  | 'MAZO';

/** Occupied seat at a truco table (`TrucoSeatDto`). */
export interface TrucoSeat {
  readonly seatNo: number;
  /** Team 0 for odd seats, team 1 for even seats. */
  readonly team: number;
  readonly studentId: string;
}

/** Call waiting for an answer in truco (`TrucoMatch.PendingCall`). */
export interface TrucoPendingCall {
  readonly type: TrucoActionType;
  readonly seatNo: number;
}

/** Card played onto the truco table (`TrucoMatch.TableCard`). */
export interface TrucoTableCard {
  readonly trick: number;
  readonly seatNo: number;
  /** Spanish deck code (`"1E"`, `"7O"`, `"12B"`, `"3C"`). */
  readonly card: string;
}

/** Outcome of an accepted envido (`TrucoMatch.EnvidoResult`). */
export interface TrucoEnvidoResult {
  readonly points: number;
  readonly seatNo: number;
}

/** Per-player view of a truco match (`TrucoMatch.PlayerView`). */
export interface TrucoMatchView {
  readonly handNo: number;
  readonly score: readonly number[];
  readonly manoSeat: number;
  readonly currentSeat: number | null;
  readonly pendingCall: TrucoPendingCall | null;
  readonly trucoValue: number;
  readonly tableCards: readonly TrucoTableCard[];
  readonly envidoResult: TrucoEnvidoResult | null;
  /** Viewer's own cards as Spanish deck codes; empty in public view. */
  readonly myCards: readonly string[];
  readonly legalActions: readonly TrucoActionType[];
  readonly finished: boolean;
  readonly winnerTeam: number | null;
}

/** Truco table as one player sees it (`TrucoTableDto`). */
export interface TrucoTable {
  readonly tableId: number;
  readonly roomId: number;
  readonly phase: CasinoTablePhase;
  readonly phaseDeadline: string | null;
  readonly version: number;
  readonly inviteCode: string | null;
  readonly seats: readonly TrucoSeat[];
  readonly mySeat: number | null;
  readonly match: TrucoMatchView | null;
}

/** Optional choices when sitting at a truco table (`TrucoSitRequestDto`). */
export interface TrucoSitOptions {
  readonly inviteCode?: string;
  readonly team?: number;
}

/** Move payload for a truco action (`TrucoActionRequestDto`). */
export interface TrucoActionRequest {
  readonly action: TrucoActionType;
  readonly card?: string;
  readonly version: number;
}

/** Games that support saved plays. */
export type CasinoSavedPlayGame = 'ROULETTE' | 'BLACKJACK';

/** Payload stored for a saved roulette play. */
export interface RouletteSavedPlayPayload {
  readonly bets: readonly RouletteBetDraft[];
}

/** Payload stored for a saved blackjack play. */
export interface BlackjackSavedPlayPayload {
  readonly bet: number;
}

export type CasinoSavedPlayPayload = RouletteSavedPlayPayload | BlackjackSavedPlayPayload;

interface CasinoSavedPlayBase {
  readonly playId: number;
  readonly name: string;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Student saved play persisted in tpi-market (`/me/saved-plays`). */
export type CasinoSavedPlay = CasinoSavedPlayBase &
  (
    | { readonly game: 'ROULETTE'; readonly payload: RouletteSavedPlayPayload }
    | { readonly game: 'BLACKJACK'; readonly payload: BlackjackSavedPlayPayload }
  );

/** Request body for creating a saved play (`POST /me/saved-plays`). */
export interface CasinoSavedPlayCreate {
  readonly game: CasinoSavedPlayGame;
  readonly name: string;
  readonly payload: CasinoSavedPlayPayload;
}

/** Request body for updating a saved play (`PUT /me/saved-plays/{playId}`). */
export interface CasinoSavedPlayUpdate {
  readonly name: string;
  readonly payload: CasinoSavedPlayPayload;
  readonly version: number;
}
