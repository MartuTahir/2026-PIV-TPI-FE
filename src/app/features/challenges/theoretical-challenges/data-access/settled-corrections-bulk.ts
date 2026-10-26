import { I18nPort } from '../../../../core/i18n';
import { reasonError } from './correction-grading';
import { gradeError, typedCents } from './grade-input';
import { formatCents, toScaleCents } from './grade-scale';
import {
  BulkImpactSummary,
  BulkRectifyItemError,
  BulkRectifyItemResult,
  BulkRectifyMode,
  BulkRectifyResponse,
  SettledCorrectionAnswer,
} from './settled-corrections.models';

/** Largest batch the back accepts (cap of 100). */
export const BULK_BATCH_SIZE = 100;

/** Splits the correction ids into batches of at most the given size (100 by default). */
export function chunkCorrectionIds(
  ids: readonly string[],
  chunkSize = BULK_BATCH_SIZE,
): string[][] {
  if (ids.length === 0 || chunkSize <= 0) {
    return [];
  }
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += chunkSize) {
    chunks.push(ids.slice(i, i + chunkSize));
  }
  return chunks;
}

/** Merges the responses of several bulk rectification batches into one. */
export function aggregateBulkResults(
  responses: readonly BulkRectifyResponse[],
): BulkRectifyResponse {
  let total = 0;
  let updated = 0;
  let unchanged = 0;
  let failed = 0;
  const results: BulkRectifyItemResult[] = [];

  for (const response of responses) {
    total += response.total;
    updated += response.updated;
    unchanged += response.unchanged;
    failed += response.failed;
    results.push(...response.results);
  }

  return { total, updated, unchanged, failed, results };
}

/**
 * Estimates locally what the rectification would do to the visible answers: how many change,
 * how many already have the grade and the net change in points.
 */
export function calculateBulkImpact(
  items: readonly SettledCorrectionAnswer[],
  mode: BulkRectifyMode,
  typedPoints: string,
  locale = 'es-AR',
): BulkImpactSummary {
  if (items.length === 0) {
    return {
      willChangeCount: 0,
      unchangedCount: 0,
      deltaPointsFormatted: formatCents(0, locale),
      deltaCents: 0,
    };
  }

  let typedTargetCents: number | null = null;
  if (mode === 'POINTS') {
    const cleaned = typedPoints.trim().replace(',', '.');
    // A grade above the maximum is rejected on confirm: it must not draw an impact either.
    const maxCents = toScaleCents(items[0].points, items[0].gradeScale);
    if (
      !cleaned ||
      !Number.isFinite(Number(cleaned)) ||
      Number(cleaned) < 0 ||
      typedCents(cleaned) > maxCents
    ) {
      return {
        willChangeCount: 0,
        unchangedCount: 0,
        deltaPointsFormatted: formatCents(0, locale),
        deltaCents: 0,
      };
    }
    typedTargetCents = typedCents(cleaned);
  }

  let willChangeCount = 0;
  let unchangedCount = 0;
  let totalDeltaCents = 0;

  for (const item of items) {
    const currentCents = toScaleCents(item.currentScore, item.gradeScale);
    let targetCents = 0;

    if (mode === 'FULL_SCORE') {
      targetCents = toScaleCents(item.points, item.gradeScale);
    } else if (mode === 'ZERO') {
      targetCents = 0;
    } else {
      targetCents = typedTargetCents ?? 0;
    }

    const diffCents = targetCents - currentCents;
    if (diffCents === 0) {
      unchangedCount++;
    } else {
      willChangeCount++;
      totalDeltaCents += diffCents;
    }
  }

  const absFormatted = formatCents(Math.abs(totalDeltaCents), locale);
  let deltaPointsFormatted = absFormatted;
  if (totalDeltaCents > 0) {
    deltaPointsFormatted = `+${absFormatted}`;
  } else if (totalDeltaCents < 0) {
    deltaPointsFormatted = `-${absFormatted}`;
  }

  return {
    willChangeCount,
    unchangedCount,
    deltaPointsFormatted,
    deltaCents: totalDeltaCents,
  };
}

/** Whether the answers of one question have different maximum points. */
export function hasDivergentMaxPoints(items: readonly SettledCorrectionAnswer[]): boolean {
  if (items.length <= 1) return false;
  const firstScaleCents = toScaleCents(items[0].points, items[0].gradeScale);
  return items.some(item => toScaleCents(item.points, item.gradeScale) !== firstScaleCents);
}

/** Validates the grade typed for a bulk rectification in POINTS mode. */
export function bulkGradeError(
  i18n: I18nPort,
  typed: string,
  items: readonly SettledCorrectionAnswer[],
): string | null {
  if (items.length === 0) {
    return null;
  }
  if (hasDivergentMaxPoints(items)) {
    return i18n.t('rectifyAnswers.bulk.divergentMaxWarning');
  }
  const maxPoints = items[0].points;
  const gradeScale = items[0]?.gradeScale ?? 100;
  return gradeError(i18n, typed, { points: maxPoints, gradeScale });
}

/** Validates the mandatory reason of a bulk rectification. */
export function bulkReasonError(i18n: I18nPort, reason: string | null | undefined): string | null {
  return reasonError(i18n, reason, true);
}

export interface BulkErrorSummaryItem {
  readonly code: BulkRectifyItemError | 'unknown';
  readonly message: string;
  readonly count: number;
}

/**
 * Groups and translates the errors of the failed answers without revealing anything about students.
 */
export function summarizeBulkErrors(
  results: readonly BulkRectifyItemResult[],
  i18n: I18nPort,
): readonly BulkErrorSummaryItem[] {
  const counts = new Map<BulkRectifyItemError | 'unknown', number>();

  for (const item of results) {
    if (item.status === 'FAILED') {
      const code = item.error ?? 'unknown';
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
  }

  const summaries: BulkErrorSummaryItem[] = [];
  for (const [code, count] of counts.entries()) {
    let message = '';
    if (code === 'unknown') {
      message = i18n.t('rectifyAnswers.bulk.errors.unknown');
    } else {
      message = i18n.t(`rectifyAnswers.bulk.errors.${code}`);
    }
    summaries.push({ code, message, count });
  }

  return summaries;
}
