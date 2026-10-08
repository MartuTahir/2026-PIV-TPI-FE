/**
 * Post-apocalypse models of the zombie biome. They are the same GLBs the 3D viewer iframe
 * ships (`assets/roadmap/world-3d/Assets`), so nothing is duplicated. They come from a
 * different pack than the Hexagon kit, so their native size is unrelated to a tile:
 * `ZOMBIE_FIT` normalizes each one so the engine can drop it on a hex without per-model code.
 */

const BASE = '/assets/roadmap/world-3d/Assets';
const DECO = `${BASE}/Zombie/Decoration`;
const CHARS = `${BASE}/Zombie/Characters`;

export const ZOMBIE_MODELS = {
  containerGreen: `${BASE}/House/Zombie/container-green.glb`,
  containerRed: `${DECO}/container-red.glb`,
  waterTower: `${DECO}/water-tower.glb`,
  trafficBarrier: `${DECO}/traffic-barrier.glb`,
  plasticBarrier: `${DECO}/plastic-barrier.glb`,
  trafficCone: `${DECO}/traffic-cone.glb`,
  barrel: `${DECO}/barrel.glb`,
  trashBags: `${DECO}/trash-bags.glb`,
  wheelsStack: `${DECO}/wheels-stack.glb`,
  streetLight: `${DECO}/street-light.glb`,
  damagedCouch: `${DECO}/damaged-couch.glb`,
  palletBroken: `${DECO}/pallet-broken.glb`,
  bloodSplat: `${DECO}/blood-splat.glb`,
  chest: `${DECO}/chest.glb`,
  streetStraight: `${DECO}/street-straight.glb`,
  streetCracked: `${DECO}/street-cracked.glb`,
  crosswalk: `${DECO}/crosswalk.glb`,
  zombieGreen: `${CHARS}/zombie-green.glb`,
  zombieBlue: `${CHARS}/zombie-blue.glb`,
  zombieHalf: `${CHARS}/zombie-half.glb`,
} as const;

/** Procedural model: two containers stacked crosswise (the "tower" of a challenge). */
export const ZOMBIE_CONTAINER_STACK = 'proc:container_stack';

export interface ZombieFit {
  /** Target size in world units of the longest side (or of the height with `byHeight`). */
  size: number;
  byHeight?: boolean;
  /** Raise it off the floor (flat decals would z-fight with the tile). */
  lift?: number;
}

const FIT: Record<string, ZombieFit> = {
  [ZOMBIE_MODELS.containerGreen]: { size: 1.9 },
  [ZOMBIE_MODELS.containerRed]: { size: 1.9 },
  [ZOMBIE_MODELS.waterTower]: { size: 3.4, byHeight: true },
  [ZOMBIE_MODELS.trafficBarrier]: { size: 1.2 },
  [ZOMBIE_MODELS.plasticBarrier]: { size: 1.0 },
  [ZOMBIE_MODELS.trafficCone]: { size: 0.6, byHeight: true },
  [ZOMBIE_MODELS.barrel]: { size: 0.75, byHeight: true },
  [ZOMBIE_MODELS.trashBags]: { size: 0.8 },
  [ZOMBIE_MODELS.wheelsStack]: { size: 0.7 },
  [ZOMBIE_MODELS.streetLight]: { size: 3.2, byHeight: true },
  [ZOMBIE_MODELS.damagedCouch]: { size: 1.5 },
  [ZOMBIE_MODELS.palletBroken]: { size: 1.0 },
  [ZOMBIE_MODELS.bloodSplat]: { size: 1.3, lift: 0.03 },
  [ZOMBIE_MODELS.chest]: { size: 0.6 },
  [ZOMBIE_MODELS.streetStraight]: { size: 3.6, lift: 0.03 },
  [ZOMBIE_MODELS.streetCracked]: { size: 3.6, lift: 0.03 },
  [ZOMBIE_MODELS.crosswalk]: { size: 3.6, lift: 0.03 },
  [ZOMBIE_MODELS.zombieGreen]: { size: 1.05, byHeight: true },
  [ZOMBIE_MODELS.zombieBlue]: { size: 1.05, byHeight: true },
  [ZOMBIE_MODELS.zombieHalf]: { size: 0.6, byHeight: true },
};

/** Fit of a zombie-pack model, or `undefined` when `model` belongs to another pack. */
export function zombieFitOf(model: string): ZombieFit | undefined {
  return FIT[model];
}

/** The rigged characters (they need precise bounds and must never be frustum-culled). */
export function isZombieCharacter(model: string): boolean {
  return model.includes('/Zombie/Characters/');
}

/** Static zombies scattered over the world, in rotation. */
export const ZOMBIE_CHARACTER_POOL: readonly string[] = [
  ZOMBIE_MODELS.zombieGreen,
  ZOMBIE_MODELS.zombieBlue,
  ZOMBIE_MODELS.zombieHalf,
];

/** Wrecks scattered over the asphalt wasteland that replaces the water. */
export const ZOMBIE_WASTELAND: readonly string[] = [
  ZOMBIE_MODELS.wheelsStack,
  ZOMBIE_MODELS.containerRed,
  ZOMBIE_MODELS.barrel,
  ZOMBIE_MODELS.trashBags,
  ZOMBIE_MODELS.trafficBarrier,
  ZOMBIE_MODELS.bloodSplat,
  ZOMBIE_MODELS.palletBroken,
  ZOMBIE_MODELS.damagedCouch,
];

/** Junk scattered on the free grass (the zombie counterpart of trees and rocks). */
export const ZOMBIE_JUNK: readonly string[] = [
  ZOMBIE_MODELS.barrel,
  ZOMBIE_MODELS.trashBags,
  ZOMBIE_MODELS.wheelsStack,
  ZOMBIE_MODELS.trafficCone,
  ZOMBIE_MODELS.palletBroken,
  ZOMBIE_MODELS.plasticBarrier,
  ZOMBIE_MODELS.streetLight,
  ZOMBIE_MODELS.damagedCouch,
  ZOMBIE_MODELS.bloodSplat,
];
