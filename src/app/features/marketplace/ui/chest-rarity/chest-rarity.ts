import { Tone } from '@2026-p4-fe/ui';

import { ChestRarity } from '../../data-access/chest.models';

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
 * Returns the semantic UI kit Tone for a chest rarity.
 */
export function chestRarityTone(rarity: ChestRarity): Tone {
  return CHEST_RARITY_TONES[rarity] ?? 'neutral';
}

/**
 * Returns the CSS class name for styling a chest rarity badge or glow.
 */
export function chestRarityClass(rarity: ChestRarity): string {
  return `rarity-${rarity.toLowerCase()}`;
}

/**
 * Returns the i18n dictionary key for a chest rarity label.
 */
export function chestRarityLabelKey(rarity: ChestRarity): string {
  return `marketplace.chests.rarity.${rarity.toLowerCase()}`;
}
