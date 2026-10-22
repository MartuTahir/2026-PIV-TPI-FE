import type { ItemKind } from '@2026-p4-fe/ui';

import { KIT_SPRITES } from './item-icon-sprites';
import {
  defaultIconVariant,
  hasIconVariants,
  iconVariants,
  variantLayers,
} from './item-icon-variants';

const fills = (layers: readonly { fill: string }[]): string[] => layers.map(layer => layer.fill);

describe('item icon variants', () => {
  it('offers variants for chests, hearts, shields and boosts only', () => {
    const kinds: ItemKind[] = ['chest', 'heart', 'shield', 'xp-boost', 'coins-boost'];
    expect(kinds.every(kind => hasIconVariants(kind))).toBe(true);
    expect(hasIconVariants('coin')).toBe(false);
    expect(iconVariants('trophy')).toEqual([]);
    expect(defaultIconVariant('fire')).toBe('');
  });

  it('lists the thirteen chest designs, oak first', () => {
    expect(iconVariants('chest').length).toBe(13);
    expect(defaultIconVariant('chest')).toBe('oak');
  });

  it('starts every other kind on its classic colours and leaves out the palette that copies them', () => {
    expect(defaultIconVariant('heart')).toBe('classic');
    expect(iconVariants('heart')).not.toContain('ruby');
    expect(iconVariants('shield')).not.toContain('sapphire');
    expect(iconVariants('xp-boost').length).toBe(13);
  });

  it('keeps the kit colours for the default variants', () => {
    expect(variantLayers('chest', 1, 'oak')).toEqual(KIT_SPRITES['chest']);
    expect(variantLayers('heart', 2, 'classic')).toEqual(KIT_SPRITES['heart2']);
    expect(variantLayers('coins-boost', 3, 'classic')).toEqual(KIT_SPRITES['coins-boost3']);
  });

  it('repaints only the coloured part of the sprite, keeping its shape', () => {
    const kit = KIT_SPRITES['shield4'];
    const emerald = variantLayers('shield', 4, 'emerald');

    expect(emerald.map(layer => layer.d)).toEqual(kit.map(layer => layer.d));
    expect(fills(emerald)).toContain('#2bc27a');
    expect(fills(emerald)).not.toContain('#2a97cf');
    // The gold rim of the strongest shield is not part of the gem.
    expect(fills(emerald)).toContain('#ffd72a');
  });

  it('clamps the tier to the sprites the kit draws', () => {
    expect(variantLayers('heart', 9, 'classic')).toEqual(KIT_SPRITES['heart3']);
    expect(variantLayers('shield', 0, 'classic')).toEqual(KIT_SPRITES['shield1']);
  });

  it('falls back to the kit colours for an unknown variant', () => {
    expect(variantLayers('xp-boost', 1, 'missing')).toEqual(KIT_SPRITES['xp-boost1']);
    expect(variantLayers('chest', 1, 'missing')).toEqual(KIT_SPRITES['chest']);
  });
});
