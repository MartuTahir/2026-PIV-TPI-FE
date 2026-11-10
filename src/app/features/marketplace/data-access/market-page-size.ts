/** Page sizes a market list offers for a view whose default size is `base`: the default and its multiples. */
export function marketPageSizeOptions(base: number): number[] {
  return [base, base * 2, base * 4];
}

/** Rows of cards of the smallest cards page: it fits on one screen. */
export const MARKET_CARD_ROWS = 2;

/**
 * Page sizes of a cards grid laid out in `columns`: whole rows only (2, 4 and 8 of them), so the
 * last row of a full page never leaves empty slots.
 */
export function marketCardPageSizeOptions(columns: number): number[] {
  return marketPageSizeOptions(Math.max(1, columns) * MARKET_CARD_ROWS);
}

/**
 * Columns of an auto-fill grid of `minTrackPx` tracks and `gapPx` gaps in `width`: as many tracks
 * (plus the gap between them) as fit, and at least one.
 */
export function fitGridColumns(width: number, minTrackPx: number, gapPx: number): number {
  return Math.max(1, Math.floor((width + gapPx) / (minTrackPx + gapPx)));
}
