import { describe, expect, it } from 'vitest';

import {
  createFeltMaterial,
  createFeltTable,
  createLeatherMaterial,
  createMetalMaterial,
  createStageTheme,
  createWoodMaterial,
  disposeObject3D,
  isWebGlAvailable,
  readCasinoPalette,
} from './casino-stage';

describe('casino-3d casino-stage', () => {
  it('returns false for isWebGlAvailable() in headless jsdom', () => {
    expect(isWebGlAvailable()).toBe(false);
  });

  it('resolves a complete CasinoPalette from theme tokens with a deterministic signature', () => {
    const theme = createStageTheme(document.body);
    const palette = readCasinoPalette(theme);

    expect(palette.felt).toBeDefined();
    expect(palette.rail).toBeDefined();
    expect(palette.gold).toBeDefined();
    expect(palette.danger).toBeDefined();
    expect(palette.success).toBeDefined();
    expect(palette.signature.split(':')).toHaveLength(8);
  });

  it.each(['round', 'oval', 'semicircle'] as const)(
    'builds and disposes a %s felt table with baize, wood rail, leather bumper, and brass trim',
    shape => {
      const palette = readCasinoPalette(createStageTheme());
      const table = createFeltTable(palette, {
        shape,
        radius: 3,
        markings:
          shape === 'semicircle'
            ? {
                kind: 'blackjack',
                payoutLine: 'BLACKJACK PAYS 3 TO 2',
                dealerRuleLine: 'Dealer stands on 17',
                insuranceLine: 'INSURANCE PAYS 2 TO 1',
                seatCount: 5,
              }
            : shape === 'oval'
              ? { kind: 'roulette' }
              : { kind: 'truco', seatCount: 4 },
      });

      const names = table.children.map(child => child.name);
      expect(names).toContain('table-felt');
      expect(names).toContain('table-base');
      expect(names).toContain('table-leather-bumper');
      expect(names).toContain('table-wood-rail');
      expect(names).toContain('table-brass-trim');

      expect(() => disposeObject3D(table)).not.toThrow();
    },
  );

  it('exposes reusable felt, wood, leather, and metal material factories for downstream games', () => {
    const palette = readCasinoPalette(createStageTheme());
    const felt = createFeltMaterial(palette);
    const wood = createWoodMaterial(palette);
    const leather = createLeatherMaterial(palette);
    const brass = createMetalMaterial(palette, 'brass');
    const chrome = createMetalMaterial(palette, 'chrome');
    const darkMetal = createMetalMaterial(palette, 'darkMetal');

    expect(felt.roughness).toBeGreaterThan(0.8);
    expect(wood.roughness).toBeLessThan(0.5);
    expect(leather.roughness).toBeGreaterThan(0.4);
    expect(brass.metalness).toBeGreaterThan(0.8);
    expect(chrome.metalness).toBeGreaterThan(0.8);
    expect(darkMetal.metalness).toBeGreaterThan(0.7);

    felt.map?.dispose();
    wood.map?.dispose();
    felt.dispose();
    wood.dispose();
    leather.dispose();
    brass.dispose();
    chrome.dispose();
    darkMetal.dispose();
  });
});
