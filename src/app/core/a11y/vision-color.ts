import { hexToHsv, normalizeHex } from '../accent/accent-color';

/**
 * Tones a custom color is mapped to in color blind mode. They are ui-kit tokens that the kit
 * remaps and checks under `data-vision` (ui-kit#106, ui-kit#142): they stay distinct from each
 * other for protanopia, deuteranopia and tritanopia, in light and dark.
 */
const SAFE_TONES = {
  primary: 'var(--accent-primary-fill)',
  success: 'var(--accent-success-fill)',
  danger: 'var(--accent-danger-fill)',
  gold: 'var(--accent-gold-fill)',
} as const;

/** Below this saturation a color reads as gray, which every type of color blindness sees. */
const GRAY_SATURATION = 0.15;

/**
 * The ui-kit categorical palette (`--category-1..8`, the same in every theme). The values are a
 * fallback for when the kit stylesheet is not on the page; `liveCategories` reads the real ones.
 */
export const KIT_CATEGORIES: readonly { readonly hex: string; readonly token: string }[] = [
  { hex: '#38bdf8', token: 'var(--category-1)' },
  { hex: '#f472b6', token: 'var(--category-2)' },
  { hex: '#a3e635', token: 'var(--category-3)' },
  { hex: '#f97316', token: 'var(--category-4)' },
  { hex: '#a78bfa', token: 'var(--category-5)' },
  { hex: '#fbbf24', token: 'var(--category-6)' },
  { hex: '#2dd4bf', token: 'var(--category-7)' },
  { hex: '#c084fc', token: 'var(--category-8)' },
];

/**
 * The categories as the kit declares them on the page, so a kit update that changes a value is
 * followed. A token that does not resolve is skipped, so a renamed one never leaves a course with
 * no colour. Without the kit stylesheet (tests, server) the copy above is used as it is.
 */
function liveCategories(): readonly { readonly hex: string; readonly token: string }[] {
  if (typeof document === 'undefined') return KIT_CATEGORIES;
  const styles = getComputedStyle(document.documentElement);
  const live = KIT_CATEGORIES.map((category, index) => ({
    token: category.token,
    hex: normalizeHex(styles.getPropertyValue(`--category-${index + 1}`)) ?? '',
  })).filter(category => category.hex);
  return live.length > 0 ? live : KIT_CATEGORIES;
}

function rgbOf(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/**
 * The kit category closest to a color a person chose, so every course or section color comes from
 * the library palette whatever was saved. It is toned per theme with `--category-mix` (styles.css):
 * deeper on light so it shows, softer on dark so it does not glare. Grays go to the secondary text tone; values that are not
 * a hex color are returned as they are.
 */
export function kitCategory(color: string | null | undefined): string | null {
  if (!color) return null;
  const hex = normalizeHex(color);
  if (!hex) return color;
  if (hexToHsv(hex).s < GRAY_SATURATION) return 'var(--tpi-text-secondary)';
  const [r, g, b] = rgbOf(hex);
  let best = KIT_CATEGORIES[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const category of liveCategories()) {
    const [cr, cg, cb] = rgbOf(category.hex);
    const distance = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (distance < bestDistance) {
      best = category;
      bestDistance = distance;
    }
  }
  return `color-mix(in oklab, ${best.token} 75%, var(--category-mix, transparent))`;
}

/**
 * The color blind safe tone closest to `color`, picked by hue: reds and pinks go to danger,
 * oranges and yellows to gold, greens and teals to success, blues and violets to primary.
 * Grays and values that are not a hex color are returned as they are.
 */
export function colorBlindSafe(color: string | null | undefined): string | null {
  if (!color) return null;
  const hex = normalizeHex(color);
  if (!hex) return color;
  const { h, s } = hexToHsv(hex);
  if (s < GRAY_SATURATION) return color;
  if (h < 20 || h >= 290) return SAFE_TONES.danger;
  if (h < 70) return SAFE_TONES.gold;
  if (h < 180) return SAFE_TONES.success;
  return SAFE_TONES.primary;
}
