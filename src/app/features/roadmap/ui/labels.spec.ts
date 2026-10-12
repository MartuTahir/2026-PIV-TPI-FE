import { describe, expect, it } from 'vitest';
import { BIOME_LABEL } from './labels';

describe('BIOME_LABEL', () => {
  it('defines labels and emojis for all active roadmap biomes', () => {
    expect(BIOME_LABEL.Forest).toEqual({ icon: '🌲', label: 'Bosque' });
    expect(BIOME_LABEL.Desert).toEqual({ icon: '🏜️', label: 'Desierto' });
    expect(BIOME_LABEL.Snow).toEqual({ icon: '❄️', label: 'Nieve' });
    expect(BIOME_LABEL.Nether).toEqual({ icon: '🌋', label: 'Lava' });
    expect(BIOME_LABEL.Space).toEqual({ icon: '🚀', label: 'Espacio' });
    expect(BIOME_LABEL.Japan).toEqual({ icon: '⛩️', label: 'Japón' });
    expect(BIOME_LABEL.Cyberpunk).toEqual({ icon: '🌃', label: 'Cyberpunk' });
  });

  it('provides an icon and human-readable label for Japan', () => {
    expect(BIOME_LABEL.Japan.icon).toBe('⛩️');
    expect(BIOME_LABEL.Japan.label).toBe('Japón');
  });
});
