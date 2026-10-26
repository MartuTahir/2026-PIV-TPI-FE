import {
  chestRarityClass,
  chestRarityLabelKey,
  chestRarityTone,
  CHEST_RARITY_TONES,
} from './chest-rarity';

describe('chest-rarity helpers', () => {
  it('maps each rarity to the correct semantic UI kit tone', () => {
    expect(chestRarityTone('COMMON')).toBe('neutral');
    expect(chestRarityTone('RARE')).toBe('primary');
    expect(chestRarityTone('EPIC')).toBe('secondary');
    expect(chestRarityTone('LEGENDARY')).toBe('gold');
  });

  it('provides a complete mapping in CHEST_RARITY_TONES', () => {
    expect(CHEST_RARITY_TONES).toEqual({
      COMMON: 'neutral',
      RARE: 'primary',
      EPIC: 'secondary',
      LEGENDARY: 'gold',
    });
  });

  it('generates the right CSS class per rarity tier', () => {
    expect(chestRarityClass('COMMON')).toBe('rarity-common');
    expect(chestRarityClass('RARE')).toBe('rarity-rare');
    expect(chestRarityClass('EPIC')).toBe('rarity-epic');
    expect(chestRarityClass('LEGENDARY')).toBe('rarity-legendary');
  });

  it('generates the lowercase i18n label key per rarity tier', () => {
    expect(chestRarityLabelKey('COMMON')).toBe('marketplace.chests.rarity.common');
    expect(chestRarityLabelKey('RARE')).toBe('marketplace.chests.rarity.rare');
    expect(chestRarityLabelKey('EPIC')).toBe('marketplace.chests.rarity.epic');
    expect(chestRarityLabelKey('LEGENDARY')).toBe('marketplace.chests.rarity.legendary');
  });
});
