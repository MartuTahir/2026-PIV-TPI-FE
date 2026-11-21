/** Games a casino room can host (tpi-market `CasinoGame`). */
export type CasinoGame = 'ROULETTE' | 'BLACKJACK' | 'TRUCO';

/** Lifecycle of a room (tpi-market `CasinoRoomStatus`); students only ever get published rooms. */
export type CasinoRoomStatus = 'DRAFT' | 'PUBLISHED' | 'PAUSED';

export type RouletteBetType =
  'STRAIGHT' | 'RED' | 'BLACK' | 'EVEN' | 'ODD' | 'LOW' | 'HIGH' | 'DOZEN' | 'COLUMN';

export type BlackjackPayout = 'THREE_TO_TWO' | 'SIX_TO_FIVE';

export type TrucoMode = 'ONE_VS_ONE' | 'TWO_VS_TWO' | 'THREE_VS_THREE';

/** Automatic refill of the bank: every Monday, or never during the cohort. */
export type CasinoRefillPeriod = 'WEEK' | 'COHORT';

export interface RouletteConfig {
  readonly minBuyIn: number;
  readonly maxBuyIn: number;
  readonly maxCashOut: number;
  readonly minBet: number;
  readonly maxBetPerSpin: number;
  /** Cap of one bet type; a type left out is only capped by `maxBetPerSpin`. */
  readonly maxBetByType: Partial<Record<RouletteBetType, number>>;
  /** Enabled bet types with what each one pays (N to 1). */
  readonly payoutByType: Partial<Record<RouletteBetType, number>>;
}

export interface BlackjackConfig {
  readonly minBuyIn: number;
  readonly maxBuyIn: number;
  readonly maxCashOut: number;
  readonly minBet: number;
  readonly maxBet: number;
  readonly seats: number;
  readonly blackjackPayout: BlackjackPayout;
  readonly allowDouble: boolean;
  readonly allowSplit: boolean;
  readonly allowInsurance: boolean;
  /** `dealer_hits_soft_17` as the case converter leaves it: it only joins a letter to `_`. */
  readonly dealerHitsSoft_17: boolean;
  readonly decks: number;
  readonly bettingWindowSeconds: number;
}

export interface TrucoConfig {
  readonly mode: TrucoMode;
  readonly points: number;
  readonly withFlor: boolean;
  /** Fixed bet of each player; it is also the buy-in of the session. */
  readonly stake: number;
  readonly commissionPercent: number;
  readonly waitSeconds: number;
  readonly disconnectToleranceSeconds: number;
}

interface CasinoRoomBase {
  readonly roomId: number;
  readonly name: string;
  /** `HH:mm:ss`; without both times the room has no schedule. */
  readonly opensAt?: string | null;
  readonly closesAt?: string | null;
  readonly sessionsPerDay?: number | null;
  readonly turnTimeoutSeconds?: number | null;
  readonly idleTimeoutSeconds?: number | null;
  /** Staff view only (`/casino/manage/rooms`). */
  readonly status?: CasinoRoomStatus;
  /** Staff view only: what an edit sends back (optimistic lock). */
  readonly version?: number;
  /** Student view only (`/casino/rooms`): whether the schedule lets it be played now. */
  readonly openNow?: boolean;
  /** Staff view only: distinct students with an active session in the room right now. */
  readonly playersNow?: number;
  /** Staff view only: tables of the room not closed yet (always 0 on the roulette). */
  readonly openTables?: number;
}

/** Who is playing in the whole course right now (`/casino/manage/live`). */
export interface CasinoLive {
  /** Distinct students: one playing in two rooms counts once. */
  readonly playersNow: number;
  readonly roomsWithPlayers: number;
  readonly openTables: number;
}

/** Search and filters of the staff room list; an absent field does not filter. */
export interface CasinoRoomFilter {
  /** Part of the name, without telling case or accents apart (up to 100 characters). */
  readonly search?: string;
  readonly game?: CasinoGame;
  readonly status?: CasinoRoomStatus;
}

/** A room as either view returns it; `game` tells which parameters `config` carries. */
export type CasinoRoom = CasinoRoomBase &
  (
    | { readonly game: 'ROULETTE'; readonly config: RouletteConfig }
    | { readonly game: 'BLACKJACK'; readonly config: BlackjackConfig }
    | { readonly game: 'TRUCO'; readonly config: TrucoConfig }
  );

/** Bank of the course and the caps per student (`/casino/manage/bank`). */
export interface CasinoBank {
  readonly bankBudget: number;
  readonly bankBalance: number;
  readonly bankReserved: number;
  readonly bankAvailable: number;
  readonly refillPeriod: CasinoRefillPeriod;
  readonly lastRefillAt?: string | null;
  /** Absent means no cap. */
  readonly maxNetWinDay?: number | null;
  readonly maxNetWinWeek?: number | null;
}

/** Totals of the casino of the course in a period (`/casino/manage/summary`). */
export interface CasinoSummary {
  readonly from?: string | null;
  readonly to?: string | null;
  readonly totalBuyIns: number;
  readonly totalPayouts: number;
  /** Payouts minus buy-ins: coins the casino created (positive) or took out (negative). */
  readonly netIssuance: number;
  readonly sessionCount: number;
  readonly roundCount: number;
  /** Up to five students with the biggest net gain in the period, the biggest first. */
  readonly topWinners?: readonly CasinoStudentNet[];
  /** Up to five students with the biggest net loss in the period, the biggest first. */
  readonly topLosers?: readonly CasinoStudentNet[];
}

/** What one student won (positive) or lost (negative) in chips in a period. */
export interface CasinoStudentNet {
  readonly studentId: string;
  readonly netChips: number;
}

/** Days of a period, in Argentina (`YYYY-MM-DD`); without them the summary covers the whole course. */
export interface CasinoDateRange {
  readonly from?: string;
  readonly to?: string;
}

/** Points of the balance chart: one per hour (a single day) or one per day. */
export type CasinoBalanceGranularity = 'HOUR' | 'DAY';

/** The balance of the bank when one hour or day closed (`/casino/manage/bank/balance-history`). */
export interface CasinoBalancePoint {
  /** Start of the hour or day, for the axis label (`Instant` with `Z`). */
  readonly periodStart: string;
  /** Its close; the open one closes now. */
  readonly at: string;
  readonly balance: number;
}

export type CasinoGameConfig = RouletteConfig | BlackjackConfig | TrucoConfig;

export type CasinoTemplateDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

/** Base values of a room of one game (`/casino/manage/templates?game=`). */
export interface CasinoRoomTemplate {
  readonly template: CasinoTemplateDifficulty;
  readonly game: CasinoGame;
  readonly name: string;
  readonly sessionsPerDay: number;
  readonly turnTimeoutSeconds: number;
  readonly idleTimeoutSeconds: number;
  readonly config: CasinoGameConfig;
}

/** What a create and an edit both send (`CasinoRoomCreateDto`, `CasinoRoomUpdateDto`). */
export interface CasinoRoomWrite {
  readonly name: string;
  /** `HH:mm`; both null means always open. */
  readonly opensAt: string | null;
  readonly closesAt: string | null;
  readonly sessionsPerDay: number;
  readonly turnTimeoutSeconds: number;
  readonly idleTimeoutSeconds: number;
  readonly config: CasinoGameConfig;
}

export interface CasinoRoomCreate extends Omit<CasinoRoomWrite, 'turnTimeoutSeconds'> {
  /** Left out for a roulette, which has no turns: tpi-market copies the one of the template. */
  readonly turnTimeoutSeconds?: number;
  readonly game: CasinoGame;
  readonly template: CasinoTemplateDifficulty;
}

export interface CasinoRoomUpdate extends CasinoRoomWrite {
  /** The version read before editing; a stale one answers 409 `casino-version-conflict`. */
  readonly version: number;
}

/** Complete PUT of the bank (`CasinoCourseConfigDto`); a cap left out means no cap. */
export interface CasinoBankConfig {
  readonly bankBudget: number;
  readonly refillPeriod: CasinoRefillPeriod;
  readonly maxNetWinDay?: number;
  readonly maxNetWinWeek?: number;
}
