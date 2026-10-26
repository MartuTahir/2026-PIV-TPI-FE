import { describe, expect, it } from 'vitest';

import {
  bestPrizeRarity,
  chestRarityClass,
  chestRarityTone,
  chestRarityToken,
} from './chest-rarity';

describe('chest-rarity', () => {
  it('maps each rarity to its expected tone', () => {
    expect(chestRarityTone('COMMON')).toBe('neutral');
    expect(chestRarityTone('RARE')).toBe('primary');
    expect(chestRarityTone('EPIC')).toBe('danger');
    expect(chestRarityTone('LEGENDARY')).toBe('gold');
    expect(chestRarityTone(null)).toBe('neutral');
    expect(chestRarityTone('UNKNOWN')).toBe('neutral');
  });

  it('maps each rarity to its expected css token', () => {
    expect(chestRarityToken('COMMON')).toBe('var(--text-muted)');
    expect(chestRarityToken('RARE')).toBe('var(--accent-primary-fill)');
    expect(chestRarityToken('EPIC')).toBe('var(--accent-danger-fill)');
    expect(chestRarityToken('LEGENDARY')).toBe('var(--accent-gold-fill)');
    expect(chestRarityToken(undefined)).toBe('var(--text-muted)');
  });

  it('generates rarity class names', () => {
    expect(chestRarityClass('COMMON')).toBe('rarity-common');
    expect(chestRarityClass('LEGENDARY')).toBe('rarity-legendary');
    expect(chestRarityClass(null)).toBe('rarity-common');
  });

  it('identifies the best rarity among prizes', () => {
    expect(bestPrizeRarity([])).toBe('COMMON');
    expect(bestPrizeRarity(null)).toBe('COMMON');
    expect(bestPrizeRarity([{ rarity: 'COMMON' }, { rarity: 'RARE' }])).toBe('RARE');
    expect(bestPrizeRarity([{ rarity: 'RARE' }, { rarity: 'LEGENDARY' }, { rarity: 'EPIC' }])).toBe(
      'LEGENDARY',
    );
  });
});
