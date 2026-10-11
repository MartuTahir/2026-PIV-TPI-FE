import { DEFAULT_WORLD, RoadmapWorld } from '../../data-access/roadmap-world';
import { MEADOW_SCENE } from './scenes/cliffs';
import { MEDIEVAL_SCENE } from './scenes/castle';
import { CYBERPUNK_SCENE } from './scenes/cyberpunk';
import { CEMETERY_SCENE } from './scenes/cemetery';
import { SNOW_SCENE } from './scenes/snow';
import { LAVA_SCENE } from './scenes/lava';
import { SPACE_SCENE } from './scenes/space';
import { WILD_WEST_SCENE } from './scenes/wild-west';
import { PIRATE_ISLAND_SCENE } from './scenes/pirate-island';
import { JAPAN_SCENE } from './scenes/japan';
import { ZOMBIE_APOCALYPSE_SCENE } from './scenes/zombie';
import { PYRAMIDS_SCENE } from './scenes/pyramids';
import { SceneArt } from './scene-types';

export * from './scene-types';

/**
 * The scene of each roadmap world in the arcade modes (HU74): the challenge's
 * world decides it. Adding a world's scene is adding its art here; a world
 * without art yet is drawn as the meadow. PLATFORM has none on purpose: its
 * cliffs became the meadow, so it is drawn as the meadow and the scene picker
 * does not show the meadow twice.
 */
export const ARCADE_SCENES: Readonly<Partial<Record<RoadmapWorld, SceneArt>>> = {
  MEADOW: MEADOW_SCENE,
  MEDIEVAL: MEDIEVAL_SCENE,
  CYBERPUNK: CYBERPUNK_SCENE,
  CEMETERY: CEMETERY_SCENE,
  SNOW: SNOW_SCENE,
  LAVA: LAVA_SCENE,
  SPACE: SPACE_SCENE,
  WILD_WEST: WILD_WEST_SCENE,
  PIRATE_ISLAND: PIRATE_ISLAND_SCENE,
  JAPAN: JAPAN_SCENE,
  ZOMBIE_APOCALYPSE: ZOMBIE_APOCALYPSE_SCENE,
  PYRAMIDS: PYRAMIDS_SCENE,
};

/**
 * The art of a world's scene.
 * @param world the challenge's world; none means the default one
 * @returns its scene, or the meadow while the world has no art
 */
export const sceneArt = (world: RoadmapWorld | null | undefined): SceneArt =>
  ARCADE_SCENES[world ?? DEFAULT_WORLD] ?? ARCADE_SCENES[DEFAULT_WORLD]!;
