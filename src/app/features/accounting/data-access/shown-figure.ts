/**
 * Largest figure the wallet writes whole (XP, coins, AI credits). Above it the cell shows
 * "999.999+" so a huge balance never runs out of its card; the whole figure stays for screen
 * readers and on hover.
 */
export const MAX_SHOWN_FIGURE = 999_999;

/** A figure as a card shows it: the text on screen, the whole one, and whether it was capped. */
export interface ShownFigure {
  readonly shown: string;
  readonly full: string;
  readonly capped: boolean;
}

/**
 * Caps a figure for display. `format` writes a number the way the language of the user does, so
 * the cap reads "999.999+" or "999,999+" like the figure it replaces.
 */
export function shownFigure(value: number, format: (value: number) => string): ShownFigure {
  const full = format(value);
  return value > MAX_SHOWN_FIGURE
    ? { shown: `${format(MAX_SHOWN_FIGURE)}+`, full, capped: true }
    : { shown: full, full, capped: false };
}
