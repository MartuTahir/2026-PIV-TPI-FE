import {
  bestPrizeRarity,
  chestRarityClass,
  chestRarityLabelKey,
  chestRarityTone,
  chestRarityToken,
  CHEST_RARITY_TOKENS,
  CHEST_RARITY_TONES,
} from './chest-rarity';

describe('chest-rarity helpers', () => {
  it('maps each rarity to the correct semantic UI kit tone', () => {
    expect(chestRarityTone('COMMON')).toBe('neutral');
    expect(chestRarityTone('RARE')).toBe('primary');
    expect(chestRarityTone('EPIC')).toBe('secondary');
    expect(chestRarityTone('LEGENDARY')).toBe('gold');
    expect(chestRarityTone(null)).toBe('neutral');
    expect(chestRarityTone(undefined)).toBe('neutral');
    expect(chestRarityTone('UNKNOWN')).toBe('neutral');
  });

  it('provides a complete mapping in CHEST_RARITY_TONES', () => {
    expect(CHEST_RARITY_TONES).toEqual({
      COMMON: 'neutral',
      RARE: 'primary',
      EPIC: 'secondary',
      LEGENDARY: 'gold',
    });
  });

  it('maps each rarity to its expected css token', () => {
    expect(chestRarityToken('COMMON')).toBe('var(--text-muted)');
    expect(chestRarityToken('RARE')).toBe('var(--accent-primary-fill)');
    expect(chestRarityToken('EPIC')).toBe('var(--accent-secondary-fill)');
    expect(chestRarityToken('LEGENDARY')).toBe('var(--accent-gold-fill)');
    expect(chestRarityToken(undefined)).toBe('var(--text-muted)');
    expect(chestRarityToken(null)).toBe('var(--text-muted)');
  });

  it('provides a complete mapping in CHEST_RARITY_TOKENS', () => {
    expect(CHEST_RARITY_TOKENS).toEqual({
      COMMON: 'var(--text-muted)',
      RARE: 'var(--accent-primary-fill)',
      EPIC: 'var(--accent-secondary-fill)',
      LEGENDARY: 'var(--accent-gold-fill)',
    });
  });

  it('generates the right CSS class per rarity tier', () => {
    expect(chestRarityClass('COMMON')).toBe('rarity-common');
    expect(chestRarityClass('RARE')).toBe('rarity-rare');
    expect(chestRarityClass('EPIC')).toBe('rarity-epic');
    expect(chestRarityClass('LEGENDARY')).toBe('rarity-legendary');
    expect(chestRarityClass(null)).toBe('rarity-common');
    expect(chestRarityClass(undefined)).toBe('rarity-common');
  });

  it('generates the lowercase i18n label key per rarity tier', () => {
    expect(chestRarityLabelKey('COMMON')).toBe('marketplace.chests.rarity.common');
    expect(chestRarityLabelKey('RARE')).toBe('marketplace.chests.rarity.rare');
    expect(chestRarityLabelKey('EPIC')).toBe('marketplace.chests.rarity.epic');
    expect(chestRarityLabelKey('LEGENDARY')).toBe('marketplace.chests.rarity.legendary');
    expect(chestRarityLabelKey(null)).toBe('marketplace.chests.rarity.common');
    expect(chestRarityLabelKey(undefined)).toBe('marketplace.chests.rarity.common');
  });

  it('identifies the best rarity among prizes', () => {
    expect(bestPrizeRarity([])).toBe('COMMON');
    expect(bestPrizeRarity(null)).toBe('COMMON');
    expect(bestPrizeRarity(undefined)).toBe('COMMON');
    expect(bestPrizeRarity([{ rarity: 'COMMON' }, { rarity: 'RARE' }])).toBe('RARE');
    expect(bestPrizeRarity([{ rarity: 'RARE' }, { rarity: 'LEGENDARY' }, { rarity: 'EPIC' }])).toBe(
      'LEGENDARY',
    );
  });
});
