/**
 * The color of each gap of a bridge, from 1: its plank, its hole and its blank in the sign share
 * it, so which word goes where is read by color and not only by number.
 */
const GAP_COLORS: readonly string[] = ['#ffd166', '#7ec8ff', '#ff8fa3', '#b8f26b', '#d9a8ff'];

/**
 * @param gap the gap's number, from 1
 * @returns its color, repeating the palette when there are more gaps than colors
 */
export const gapColor = (gap: number): string => GAP_COLORS[(gap - 1) % GAP_COLORS.length];
