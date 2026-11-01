import { biomeStyle, type BiomeStyle } from '../../data-access/badges/badge-biome';
import type { Biome } from '../../data-access/roadmap/biomes';
import type { Biome as WorldBiome } from '../../domain/world-gen/world-types';

/** The biome of the roadmap that each palette of the 3D world stands for. */
const ROADMAP_BIOME: Readonly<Record<WorldBiome, Biome>> = {
  meadow: 'Forest',
  desert: 'Desert',
  snow: 'Snow',
  lava: 'Nether',
  space: 'Space',
  japan: 'Japan',
  zombie: 'Zombie',
  cemetery: 'Cemetery',
  cyberpunk: 'Cyberpunk',
  pirate: 'pirate',
};

/**
 * The colours of the card of an island, in the biome of its unit, as CSS custom properties (the
 * same palettes as the badge celebration).
 * @param biome the biome of the unit in the 3D world, when it has one
 * @returns CSS custom properties for the frame, the surface and the emoji tile
 */
export function islandLook(biome: WorldBiome | undefined): BiomeStyle {
  return biomeStyle(ROADMAP_BIOME[biome ?? 'meadow']);
}
