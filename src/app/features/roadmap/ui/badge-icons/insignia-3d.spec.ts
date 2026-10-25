import { describe, expect, it } from 'vitest';

import { GENERIC_ICONS } from './generic-icons';
import { insignia3dSvg } from './insignia-3d';

const colors = {
  1: 'var(--test-outline)',
  2: 'var(--test-main)',
  3: 'var(--test-detail)',
};
const theme = {
  gold: 'var(--test-gold)',
  surface: 'var(--test-surface)',
  outline: 'var(--test-outline)',
};

describe('3D badge art', () => {
  it('embosses the original pixel grid on a medallion without changing its identity', () => {
    const icon = GENERIC_ICONS['generic_gem'];
    const svg = insignia3dSvg('generic_gem', icon, colors, theme);

    expect(svg).toContain('id="medal-rim"');
    expect(svg).toContain('id="medal-face"');
    expect(svg).toContain('feDropShadow');
    expect(svg).toContain('id="emblem-face"');
    expect(svg).toContain('id="emblem-side"');
    expect(svg).toContain('m43 31');
    expect(svg).not.toContain('pixel-2');
    expect(svg).toContain('var(--test-main)');
  });

  it('keeps each badge art distinct instead of replacing it with challenge icon art', () => {
    const gem = insignia3dSvg('generic_gem', GENERIC_ICONS['generic_gem'], colors, theme);
    const sword = insignia3dSvg('generic_sword', GENERIC_ICONS['generic_sword'], colors, theme);

    expect(gem).not.toBe(sword);
    expect(gem).toContain('m43 31');
    expect(sword).toContain('m64 22 12 39');
  });
});
