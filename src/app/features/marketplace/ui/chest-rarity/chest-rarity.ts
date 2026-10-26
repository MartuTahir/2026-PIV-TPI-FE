import { Tone } from '@2026-p4-fe/ui';

import { ChestRarity, compareRarity } from '../../data-access/chest.models';

/**
 * Mapping from chest rarity tiers to Institutional UI Kit badge/callout tones.
 */
export const CHEST_RARITY_TONES: Readonly<Record<ChestRarity, Tone>> = {
  COMMON: 'neutral',
  RARE: 'primary',
  EPIC: 'danger',
  LEGENDARY: 'gold',
};

/**
 * Mapping from chest rarity tiers to CSS theme variables.
 */
export const CHEST_RARITY_TOKENS: Readonly<Record<ChestRarity, string>> = {
  COMMON: 'var(--text-muted)',
  RARE: 'var(--accent-primary-fill)',
  EPIC: 'var(--accent-danger-fill)',
  LEGENDARY: 'var(--accent-gold-fill)',
};

/**
 * Returns the UI Kit tone corresponding to a chest rarity tier.
 */
export function chestRarityTone(rarity: string | undefined | null): Tone {
  if (!rarity || !(rarity in CHEST_RARITY_TONES)) {
    return 'neutral';
  }
  return CHEST_RARITY_TONES[rarity as ChestRarity];
}

/**
 * Returns the CSS variable token corresponding to a chest rarity tier.
 */
export function chestRarityToken(rarity: string | undefined | null): string {
  if (!rarity || !(rarity in CHEST_RARITY_TOKENS)) {
    return 'var(--text-muted)';
  }
  return CHEST_RARITY_TOKENS[rarity as ChestRarity];
}

/**
 * Returns the CSS class corresponding to a chest rarity tier (e.g. 'rarity-legendary').
 */
export function chestRarityClass(rarity: string | undefined | null): string {
  if (!rarity) {
    return 'rarity-common';
  }
  return `rarity-${String(rarity).toLowerCase()}`;
}

/**
 * Finds the highest rarity among a list of items/prizes.
 * Defaults to 'COMMON' if empty or invalid.
 */
export function bestPrizeRarity(
  prizes: readonly { readonly rarity?: ChestRarity | null }[] | undefined | null,
): ChestRarity {
  if (!prizes || prizes.length === 0) {
    return 'COMMON';
  }
  return prizes.reduce<ChestRarity>((best, item) => {
    if (!item.rarity) return best;
    return compareRarity(item.rarity, best) > 0 ? item.rarity : best;
  }, 'COMMON');
}
