// Business rules of the ranking (02-modelo-de-datos.md §7 "Reglas del ranking").
// Pure functions, without Angular or rxjs: tested directly with Vitest. Consumed by the
// `InMemoryRankingAdapter` today and reused by the `HttpRankingAdapter` / backend in Phase 3.

import { RankingOrder, RankingRow, Zone } from '../data-access/ranking.models';

/** RF-RNK-09: the P90/P10 percentiles are only activated with 10 or more enrolled. */
const MIN_ENROLLED_PERCENTILES = 10;

export function activeCutoffs(totalEnrolled: number): boolean {
  return totalEnrolled >= MIN_ENROLLED_PERCENTILES;
}

/** Second of the last XP movement; rows that never earned XP go after everyone. */
function reachedAtSecond(row: RankingRow): number {
  return row.xpReachedAt ? Math.floor(Date.parse(row.xpReachedAt) / 1000) : Number.MAX_SAFE_INTEGER;
}

/**
 * Sorts the cohort and reassigns `position` (1..n).
 * When order is 'XP' (default):
 *   Order: total XP desc and, on a tie, the RF-RNK-11 tiebreak cascade:
 *     1° more badges · 2° fewer historical lost lives · 3° more completed exercises ·
 *     4° reached that XP first (last XP movement, to the second).
 * When order is 'SCORE' (T-45.11):
 *   Order: avgScore desc (nulls last) and, on a tie, the RF-RNK-11 tiebreak cascade
 *   without the 4° criterion (XP does not enter).
 * Returns a new array; does not mutate the input.
 */
export function sortCohort<T extends RankingRow>(
  rows: readonly T[],
  order: RankingOrder = 'XP',
): T[] {
  return [...rows]
    .sort((a, b) => {
      if (order === 'SCORE') {
        const aScore = a.avgScore;
        const bScore = b.avgScore;
        if (aScore == null && bScore != null) return 1;
        if (aScore != null && bScore == null) return -1;
        if (aScore != null && bScore != null) {
          const scoreDiff = bScore - aScore;
          if (scoreDiff !== 0) return scoreDiff;
        }
      } else {
        const xpDiff = b.xpTotal - a.xpTotal;
        if (xpDiff !== 0) return xpDiff;
      }
      return (
        b.badges - a.badges ||
        (a.lostLives ?? 0) - (b.lostLives ?? 0) ||
        b.completedExercises - a.completedExercises ||
        (order === 'XP' ? reachedAtSecond(a) - reachedAtSecond(b) : 0)
      );
    })
    .map((row, i) => ({ ...row, position: i + 1 }));
}

/** Real percentile of a position (P100 = 1st, decreasing towards the last). */
export function percentileOf(position: number, totalEnrolled: number): number {
  if (totalEnrolled <= 0) return 0;
  return Math.round(((totalEnrolled - position + 1) / totalEnrolled) * 100);
}

/**
 * Zone of a position: P90 = top decile, P10 = bottom decile.
 * `none` whenever the cohort does not reach the minimum number of enrolled (RF-RNK-09).
 */
export function zoneOf(position: number, totalEnrolled: number): Zone {
  if (!activeCutoffs(totalEnrolled)) return 'none';
  const decile = Math.max(1, Math.floor(totalEnrolled * 0.1));
  if (position <= decile) return 'p90';
  if (position > totalEnrolled - decile) return 'p10';
  return 'none';
}

// Both rules are also evaluated over the student's ANONYMOUS rows (`RankingAnonRow`),
// which keep `zone`, `lostLives` and `mandatoryPassedPct`. That is why the
// parameter is the subset of fields the rule needs, not the whole `RankingRow`.
type PromotionData = Pick<RankingRow, 'zone' | 'lostLives' | 'mandatoryPassedPct'>;
type RiskData = Pick<RankingRow, 'zone' | 'mandatoryPassedPct'>;

/**
 * Promotion candidate (RF-RNK-05): P90 **and** never lost a life **and** 100 % of
 * mandatory items passed.
 * Without lost-lives data (`null`) nobody is a candidate: unknown is not a clean record.
 */
export function isCandidatePromotion(row: PromotionData): boolean {
  return row.zone === 'p90' && row.lostLives === 0 && row.mandatoryPassedPct >= 100;
}

/**
 * Regularity risk (RF-RNK-06): P10 **and** did not pass all the exercises
 * (approximated with mandatory passed < 100 %).
 */
export function inRiskRegularity(row: RiskData): boolean {
  return row.zone === 'p10' && row.mandatoryPassedPct < 100;
}

/** XP or Score between a row and the position right above it (the next one to reach). */
export type PositionGap =
  | { kind: 'top' }
  | { kind: 'tied'; position: number }
  | { kind: 'behind'; position: number; xp?: number; score?: number };

/**
 * How far a row is from the position above it, read from the same list the ranking shows.
 * `top` for the first place; `tied` when the row above has the same primary metric (the tiebreak decides).
 * Null when the row above is not in the list (it cannot happen with a full cohort).
 */
export function positionGap(
  row: Pick<RankingRow, 'position' | 'xpTotal'> & Partial<Pick<RankingRow, 'avgScore'>>,
  rows: readonly (Pick<RankingRow, 'position' | 'xpTotal'> &
    Partial<Pick<RankingRow, 'avgScore'>>)[],
  order: RankingOrder = 'XP',
): PositionGap | null {
  if (row.position <= 1) return { kind: 'top' };
  const above = rows.find(r => r.position === row.position - 1);
  if (!above) return null;

  if (order === 'SCORE') {
    if (above.avgScore == null && row.avgScore == null) {
      return { kind: 'tied', position: above.position };
    }
    if (above.avgScore != null && row.avgScore != null) {
      const diff = Math.round((above.avgScore - row.avgScore) * 10) / 10;
      if (diff <= 0) {
        return { kind: 'tied', position: above.position };
      }
      return { kind: 'behind', position: above.position, score: diff };
    }
    if (above.avgScore != null && row.avgScore == null) {
      return { kind: 'behind', position: above.position, score: above.avgScore };
    }
    return { kind: 'tied', position: above.position };
  }

  const xp = above.xpTotal - row.xpTotal;
  return xp <= 0
    ? { kind: 'tied', position: above.position }
    : { kind: 'behind', position: above.position, xp };
}

/** One condition of the promotion (RF-RNK-05): met, not met, or unknown (no data). */
export type CheckState = 'ok' | 'pending' | 'unknown';

export interface PromotionChecklist {
  /** In the P90 zone; `unknown` while the zones are off (fewer than 10 enrolled, RF-RNK-09). */
  zone: CheckState;
  /** Never lost a life; `unknown` when the source did not bring lost lives. */
  lostLives: CheckState;
  /** 100 % of the mandatory items passed. */
  mandatory: CheckState;
}

/**
 * The three conditions of {@link isCandidatePromotion}, one by one, so the student sees which
 * ones they already meet and which are missing instead of a bare percentile.
 */
export function promotionChecklist(row: PromotionData, totalEnrolled: number): PromotionChecklist {
  return {
    zone: !activeCutoffs(totalEnrolled) ? 'unknown' : row.zone === 'p90' ? 'ok' : 'pending',
    lostLives: row.lostLives === null ? 'unknown' : row.lostLives === 0 ? 'ok' : 'pending',
    mandatory: row.mandatoryPassedPct >= 100 ? 'ok' : 'pending',
  };
}
