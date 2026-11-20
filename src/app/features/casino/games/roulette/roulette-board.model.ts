import { RouletteBetDraft, RouletteColor } from '../../data-access/casino-play.models';
import {
  FitRoulettePlayResult,
  RouletteFitReason,
  fitRoulettePlay,
} from '../../data-access/casino-saved-plays.store';
import { RouletteBetType, RouletteConfig } from '../../data-access/casino.models';
import { rouletteColorOf } from './roulette-wheel.model';

/** Maximum distinct bets accepted by `RouletteSpinRequestDto.MAX_BETS`. */
export const MAX_ROULETTE_BETS_PER_SPIN = 50;

/** Duration of each betting window in seconds. */
export const ROULETTE_WINDOW_SECONDS = 30;

/** Maximum recent winning numbers kept in the history strip. */
export const ROULETTE_HISTORY_LIMIT = 10;

/** Standard casino chip color categories matching `ui/casino-3d/chip-mesh.ts`. */
export type ChipColorTier = 'white' | 'red' | 'green' | 'black' | 'purple' | 'orange';

/** One clickable betting spot on the European roulette layout. */
export interface RouletteSpot {
  readonly id: string;
  readonly type: RouletteBetType;
  readonly selection: number | null;
}

/** One straight-number cell (1–36) in the classic 3x12 European grid. */
export interface RouletteGridCell extends RouletteSpot {
  readonly number: number;
  readonly color: RouletteColor;
  /** Visual row index: `0` = top (3,6..36), `1` = middle (2,5..35), `2` = bottom (1,4..34). */
  readonly row: 0 | 1 | 2;
  /** Visual column index `0..11`. */
  readonly col: number;
}

/** Result of a board mutation (`add`, `double`, `apply`). */
export interface RouletteBoardUpdate {
  readonly ok: boolean;
  readonly bets: readonly RouletteBetDraft[];
  readonly reason?: RouletteFitReason | 'maxBetsReached';
}

/** One item in the recent winning-number strip. */
export interface RouletteHistoryEntry {
  readonly roundId: number;
  readonly number: number;
  readonly color: RouletteColor;
}

/** World coordinates (XZ on `y = 0`) matching `paintRouletteMarkings` on the oval 3D table. */
export interface FeltWorldPoint {
  readonly x: number;
  readonly z: number;
}

/** Canonical identifier for a betting spot (`"STRAIGHT:17"`, `"DOZEN:1"`, `"RED"`). */
export function spotId(type: RouletteBetType, selection?: number | null): string {
  return selection === undefined || selection === null ? type : `${type}:${selection}`;
}

/** Builds a normalized {@link RouletteSpot}. */
export function createSpot(type: RouletteBetType, selection?: number | null): RouletteSpot {
  const normalized = selection === undefined ? null : selection;
  return { id: spotId(type, normalized), type, selection: normalized };
}

/** Classic European 3x12 number grid (top row: 3,6..36; middle: 2,5..35; bottom: 1,4..34). */
export const ROULETTE_GRID_ROWS: readonly (readonly RouletteGridCell[])[] = (
  [0, 1, 2] as const
).map(row =>
  Array.from({ length: 12 }, (_, col) => {
    const number = col * 3 + (3 - row);
    return {
      id: spotId('STRAIGHT', number),
      type: 'STRAIGHT' as const,
      selection: number,
      number,
      color: rouletteColorOf(number),
      row,
      col,
    };
  }),
);

/** Zero straight spot sitting on the left nose of the European layout. */
export const ROULETTE_ZERO_SPOT: RouletteSpot = createSpot('STRAIGHT', 0);

/**
 * Column spots aligned to each row of {@link ROULETTE_GRID_ROWS}.
 * Matches `RouletteEngine.java`: `(number - 1) % 3 + 1` → top row (3,6..36) is column 3,
 * middle row (2,5..35) is column 2, bottom row (1,4..34) is column 1.
 */
export const ROULETTE_COLUMN_SPOTS: readonly RouletteSpot[] = [
  createSpot('COLUMN', 3),
  createSpot('COLUMN', 2),
  createSpot('COLUMN', 1),
];

/** Dozen spots: 1st 12 (1–12), 2nd 12 (13–24), 3rd 12 (25–36). */
export const ROULETTE_DOZEN_SPOTS: readonly RouletteSpot[] = [
  createSpot('DOZEN', 1),
  createSpot('DOZEN', 2),
  createSpot('DOZEN', 3),
];

/** Six even-money outside spots in European layout order. */
export const ROULETTE_OUTSIDE_SPOTS: readonly RouletteSpot[] = [
  createSpot('LOW'),
  createSpot('EVEN'),
  createSpot('RED'),
  createSpot('BLACK'),
  createSpot('ODD'),
  createSpot('HIGH'),
];

/** Standard denomination pool prioritizing European clay-chip colors (1, 5, 25, 100, 500, 1000). */
const CHIP_CANDIDATE_LADDER = [1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000] as const;

/**
 * Derives 4–5 practical chip denominations from the room's `minBet` and `maxBetPerSpin`.
 * Always includes a chip usable at `minBet` and favors standard casino denominations
 * (`1, 5, 25, 100, 500, 1000`) when they fall within the room's range.
 */
export function deriveChipDenominations(minBet: number, maxBetPerSpin: number): readonly number[] {
  const safeMin = Math.max(1, Math.floor(Number.isFinite(minBet) ? minBet : 1));
  const safeMax = Math.max(
    safeMin,
    Math.floor(Number.isFinite(maxBetPerSpin) ? maxBetPerSpin : safeMin),
  );

  if (safeMin === safeMax) {
    return [safeMin];
  }

  const preferred = [1, 5, 25, 100, 500, 1000].filter(d => d >= safeMin && d <= safeMax);
  const candidates = new Set<number>([safeMin, ...preferred]);

  // Fill from the broader ladder when preferred standards yield fewer than 4 choices.
  if (candidates.size < 4) {
    for (const step of CHIP_CANDIDATE_LADDER) {
      if (step >= safeMin && step <= safeMax) {
        candidates.add(step);
      }
    }
  }

  // For tight ranges (e.g. minBet=1, maxBet=8), add clean intermediate multiples of minBet.
  if (candidates.size < 4) {
    for (const mult of [2, 3, 4, 5, 10]) {
      const value = safeMin * mult;
      if (value > safeMin && value <= safeMax) {
        candidates.add(value);
      }
    }
  }

  const sorted = [...candidates].sort((a, b) => a - b);
  if (sorted.length <= 5) {
    return sorted;
  }

  // Keep safeMin + 4 well-spaced denominations up to safeMax (preferring standard clay chips).
  const picked: number[] = [sorted[0]];
  const rest = sorted.slice(1);
  const targetExtras = 4;
  for (let i = 0; i < targetExtras; i++) {
    const pos = Math.round(((i + 1) * (rest.length - 1)) / targetExtras);
    const val = rest[pos];
    if (!picked.includes(val)) {
      picked.push(val);
    }
  }
  return picked.sort((a, b) => a - b);
}

/** Maps a chip denomination to its standard European clay-chip color tier. */
export function chipColorTier(denomination: number): ChipColorTier {
  if (denomination >= 1000) return 'orange';
  if (denomination >= 500) return 'purple';
  if (denomination >= 100) return 'black';
  if (denomination >= 25) return 'green';
  if (denomination >= 5) return 'red';
  return 'white';
}

/** Total chips currently staked across all spots on the board. */
export function totalBoardStake(bets: readonly RouletteBetDraft[]): number {
  return bets.reduce((sum, bet) => sum + bet.amount, 0);
}

/** Amount currently placed on `spot`, or `0` when empty. */
export function amountAtSpot(
  bets: readonly RouletteBetDraft[],
  type: RouletteBetType,
  selection?: number | null,
): number {
  const key = spotId(type, selection);
  const found = bets.find(bet => spotId(bet.type, bet.selection) === key);
  return found?.amount ?? 0;
}

/**
 * Adds `amount` chips to `spot`, checking room bet-type availability, spot/type caps,
 * spin cap, bet count limit, and available student chips.
 */
export function addChipToBoard(
  bets: readonly RouletteBetDraft[],
  spot: RouletteSpot,
  amount: number,
  config: RouletteConfig,
  chips: number,
): RouletteBoardUpdate {
  const payouts = config.payoutByType ?? {};
  if (payouts[spot.type] === undefined) {
    return { ok: false, bets, reason: 'typeDisabled' };
  }
  if (!Number.isInteger(amount) || amount <= 0) {
    return { ok: false, bets, reason: 'belowMinBet' };
  }

  const existingIndex = bets.findIndex(bet => spotId(bet.type, bet.selection) === spot.id);
  if (existingIndex === -1 && bets.length >= MAX_ROULETTE_BETS_PER_SPIN) {
    return { ok: false, bets, reason: 'maxBetsReached' };
  }

  const currentSpotAmount = existingIndex >= 0 ? bets[existingIndex].amount : 0;
  const nextSpotAmount = currentSpotAmount + amount;

  const typeLimit = config.maxBetByType?.[spot.type];
  if (typeLimit !== undefined && nextSpotAmount > typeLimit) {
    return { ok: false, bets, reason: 'aboveTypeCap' };
  }

  const nextTotal = totalBoardStake(bets) + amount;
  if (nextTotal > config.maxBetPerSpin) {
    return { ok: false, bets, reason: 'aboveSpinCap' };
  }
  if (nextTotal > chips) {
    return { ok: false, bets, reason: 'insufficientChips' };
  }

  const nextBets =
    existingIndex >= 0
      ? bets.map((bet, index) =>
          index === existingIndex ? { ...bet, amount: nextSpotAmount } : bet,
        )
      : [
          ...bets,
          spot.selection === null
            ? { type: spot.type, amount: nextSpotAmount }
            : { type: spot.type, selection: spot.selection, amount: nextSpotAmount },
        ];

  return { ok: true, bets: nextBets };
}

/**
 * Subtracts `amount` chips from `spot`, removing the bet entry once its amount reaches `0` or below.
 */
export function removeChipFromBoard(
  bets: readonly RouletteBetDraft[],
  spot: RouletteSpot,
  amount: number,
): readonly RouletteBetDraft[] {
  const existingIndex = bets.findIndex(bet => spotId(bet.type, bet.selection) === spot.id);
  if (existingIndex === -1) return bets;

  const nextAmount = bets[existingIndex].amount - Math.max(1, Math.floor(amount));
  if (nextAmount <= 0) {
    return bets.filter((_, index) => index !== existingIndex);
  }
  return bets.map((bet, index) => (index === existingIndex ? { ...bet, amount: nextAmount } : bet));
}

/**
 * Doubles every bet currently placed on the board if the doubled board fits all limits and chips.
 */
export function doubleBoard(
  bets: readonly RouletteBetDraft[],
  config: RouletteConfig,
  chips: number,
): RouletteBoardUpdate {
  if (bets.length === 0) {
    return { ok: false, bets, reason: 'empty' };
  }
  const doubled = bets.map(bet => ({ ...bet, amount: bet.amount * 2 }));
  const fit = fitRoulettePlay(doubled, config, chips);
  if (!fit.ok) {
    return { ok: false, bets, reason: fit.reason };
  }
  return { ok: true, bets: doubled };
}

/**
 * Validates and normalizes a saved (or repeated) roulette play against the current room limits
 * and student chip balance using {@link fitRoulettePlay}.
 */
export function applyRoulettePlay(
  drafts: readonly RouletteBetDraft[],
  config: RouletteConfig,
  chips: number,
): RouletteBoardUpdate {
  const merged = mergeDuplicateBets(drafts);
  if (merged.length > MAX_ROULETTE_BETS_PER_SPIN) {
    return { ok: false, bets: [], reason: 'maxBetsReached' };
  }
  const fit = fitRoulettePlay(merged, config, chips);
  if (!fit.ok) {
    return { ok: false, bets: [], reason: fit.reason };
  }
  return { ok: true, bets: merged };
}

/** Validates the current board for spinning via {@link fitRoulettePlay}. */
export function validateBoardForSpin(
  bets: readonly RouletteBetDraft[],
  config: RouletteConfig,
  chips: number,
): FitRoulettePlayResult {
  return fitRoulettePlay(bets, config, chips);
}

/** Merges any duplicate `(type, selection)` entries while preserving first-seen order. */
export function mergeDuplicateBets(bets: readonly RouletteBetDraft[]): readonly RouletteBetDraft[] {
  const indexByKey = new Map<string, number>();
  const out: RouletteBetDraft[] = [];

  for (const bet of bets) {
    const key = spotId(bet.type, bet.selection);
    const existingIndex = indexByKey.get(key);
    if (existingIndex === undefined) {
      indexByKey.set(key, out.length);
      out.push(
        bet.selection === undefined || bet.selection === null
          ? { type: bet.type, amount: bet.amount }
          : { type: bet.type, selection: bet.selection, amount: bet.amount },
      );
    } else {
      out[existingIndex] = {
        ...out[existingIndex],
        amount: out[existingIndex].amount + bet.amount,
      };
    }
  }

  return out;
}

/**
 * Computes the world-space `(x, z)` center of a betting spot on the oval 3D table
 * created with `createFeltTable({ shape: 'oval', radius, radiusZ, markings: { kind: 'roulette' } })`.
 * Mirrors the exact geometry in `paintRouletteMarkings` (`ui/casino-3d/casino-stage.ts`).
 */
export function feltSpotWorldPosition(
  type: RouletteBetType,
  selection: number | null | undefined,
  tableRadius = 3.6,
  tableRadiusZ = 2.2,
): FeltWorldPoint {
  // Normalized canvas coordinates [0..1] mirroring paintRouletteMarkings:
  const gridLeft = 0.455;
  const gridTop = 0.24;
  const cellW = 0.45 / 13;
  const cellH = 0.34 / 3;
  const zeroW = cellW * 1.15;
  const dozensY = gridTop + cellH * 3;
  const dozenH = cellH * 0.85;
  const outsideY = dozensY + dozenH;

  let nx = gridLeft;
  let ny = gridTop + cellH * 1.5;

  switch (type) {
    case 'STRAIGHT': {
      const num = selection ?? 0;
      if (num === 0) {
        nx = gridLeft - zeroW * 0.46;
        ny = gridTop + cellH * 1.5;
      } else {
        const col = Math.floor((num - 1) / 3);
        const row = 3 - (((num - 1) % 3) + 1);
        nx = gridLeft + (col + 0.5) * cellW;
        ny = gridTop + (row + 0.5) * cellH;
      }
      break;
    }
    case 'COLUMN': {
      const sel = selection ?? 1;
      const row = 3 - sel;
      nx = gridLeft + 12.5 * cellW;
      ny = gridTop + (row + 0.5) * cellH;
      break;
    }
    case 'DOZEN': {
      const idx = Math.max(0, Math.min(2, (selection ?? 1) - 1));
      nx = gridLeft + (idx * 4 + 2) * cellW;
      ny = dozensY + dozenH * 0.5;
      break;
    }
    case 'LOW':
      nx = gridLeft + 1 * cellW;
      ny = outsideY + dozenH * 0.5;
      break;
    case 'EVEN':
      nx = gridLeft + 3 * cellW;
      ny = outsideY + dozenH * 0.5;
      break;
    case 'RED':
      nx = gridLeft + 5 * cellW;
      ny = outsideY + dozenH * 0.5;
      break;
    case 'BLACK':
      nx = gridLeft + 7 * cellW;
      ny = outsideY + dozenH * 0.5;
      break;
    case 'ODD':
      nx = gridLeft + 9 * cellW;
      ny = outsideY + dozenH * 0.5;
      break;
    case 'HIGH':
      nx = gridLeft + 11 * cellW;
      ny = outsideY + dozenH * 0.5;
      break;
  }

  return {
    x: nx * 2 * tableRadius - tableRadius,
    z: ny * 2 * tableRadiusZ - tableRadiusZ,
  };
}
