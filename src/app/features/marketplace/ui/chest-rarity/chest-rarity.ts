import { Tone } from '@2026-p4-fe/ui';

import { ChestRarity, compareRarity } from '../../data-access/chest.models';

/**
 * Mapping of chest rarity tiers to semantic UI kit badge tones (US-12002, DEC-031).
 * Common uses the neutral grey chip, Rare the primary blue, Epic the secondary purple,
 * and Legendary the gold accent.
 */
export const CHEST_RARITY_TONES: Readonly<Record<ChestRarity, Tone>> = {
  COMMON: 'neutral',
  RARE: 'primary',
  EPIC: 'secondary',
  LEGENDARY: 'gold',
};

/**
 * Mapping from chest rarity tiers to CSS theme variables (DEC-031, ui-kit#214).
 */
export const CHEST_RARITY_TOKENS: Readonly<Record<ChestRarity, string>> = {
  COMMON: 'var(--text-muted)',
  RARE: 'var(--accent-primary-fill)',
  EPIC: 'var(--accent-secondary-fill)',
  LEGENDARY: 'var(--accent-gold-fill)',
};

/**
 * Returns the semantic UI kit Tone for a chest rarity.
 * Defaults to 'neutral' if null, undefined or unknown.
 */
export function chestRarityTone(rarity: ChestRarity | string | undefined | null): Tone {
  if (!rarity || !(rarity in CHEST_RARITY_TONES)) {
    return 'neutral';
  }
  return CHEST_RARITY_TONES[rarity as ChestRarity];
}

/**
 * Returns the CSS variable token corresponding to a chest rarity tier.
 * Defaults to 'var(--text-muted)' if null, undefined or unknown.
 */
export function chestRarityToken(rarity: ChestRarity | string | undefined | null): string {
  if (!rarity || !(rarity in CHEST_RARITY_TOKENS)) {
    return 'var(--text-muted)';
  }
  return CHEST_RARITY_TOKENS[rarity as ChestRarity];
}

/**
 * Returns the CSS class name for styling a chest rarity badge or glow (e.g. 'rarity-common').
 */
export function chestRarityClass(rarity: ChestRarity | string | undefined | null): string {
  if (!rarity) {
    return 'rarity-common';
  }
  return `rarity-${String(rarity).toLowerCase()}`;
}

/**
 * Returns the i18n dictionary key for a chest rarity label.
 */
export function chestRarityLabelKey(rarity: ChestRarity | string | undefined | null): string {
  if (!rarity) {
    return 'marketplace.chests.rarity.common';
  }
  return `marketplace.chests.rarity.${String(rarity).toLowerCase()}`;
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
