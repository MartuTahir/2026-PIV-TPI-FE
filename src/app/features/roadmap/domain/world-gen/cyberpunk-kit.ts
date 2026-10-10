/**
 * Cyberpunk biome catalog (Quaternius "Cyberpunk Game Kit"): which GLB plays which role in the
 * generated world, and how each one is fitted onto a hex tile (~2 units wide).
 * The world generator picks models from here; the 3D engine applies `cyberFitOf` and the neon palette.
 */

import { G } from './auto-tiler';

const BASE = `${G}/decoration/cyberpunk`;
const glb = (name: string): string => `${BASE}/${name}.glb`;

type Tower = 'blue' | 'green' | 'red' | 'yellow';

export const CYBER = {
  /** Section flag at the spawn. */
  flag: glb('light-square'),
  /** Market next to the spawn: the Cyberpunk Bar (Nick Slough, Poly Pizza). */
  market: glb('bar'),
  /** Library (the librarian's building): a data terminal. */
  library: glb('computer'),
  /** Final building (castle slot). */
  castle: glb('computer-large'),
  /** Challenge towers: a floating platform per section colour (two shapes), guarded by robots. */
  towers: {
    blue: glb('platform-a'),
    green: glb('platform-b'),
    red: glb('platform-a'),
    yellow: glb('platform-b'),
  } satisfies Record<Tower, string>,
  /** Robots posted around each tower (ground) and hovering next to it (flying). */
  robots: {
    ground: [glb('robot-legs-gun'), glb('robot-large')],
    flying: [glb('robot-flying')],
  },
  /** Attachment buildings, used in turn (BIOME_BUILDINGS in world-gen.ts). */
  homes: [
    glb('ac-stacked'),
    glb('air-conditioner-wide'),
    glb('computer'),
    glb('tv-wide'),
    glb('tank'),
    glb('turret-gun'),
  ],
  /** Floating decks that replace the mountain ring (the "floating islands" of the kit art). */
  platforms: [glb('platform-a'), glb('platform-b')],
  /** Props scattered over the map: turrets, streetlights and antennas. */
  decor: [
    glb('turret-gun'),
    glb('turret-gun-b'),
    glb('turret-cannon'),
    glb('streetlight'),
    glb('antenna'),
    glb('antenna-dish'),
  ],
  /** Props next to the market. */
  marketProps: [glb('lootbox'), glb('tank'), glb('computer')],
  /** Small pieces on the outer islets (instead of rocks). */
  isletProps: [glb('antenna'), glb('streetlight'), glb('turret-gun')],
} as const;

/** Neon palette: tiles cycle through `tiles`, roads glow with `road`, water is deep indigo. */
export const CYBER_NEON = {
  tiles: [0x140f4f, 0x1a1470, 0x2b1566, 0x10307a],
  tileGlow: [0x3b5bdb, 0x7c3aed, 0x2563eb, 0x9333ea],
  road: 0x00e5ff,
  roadBase: 0x120a2e,
  water: 0x07031a,
  waterGlow: 0x6d28d9,
  sky: 0x0a0221,
  hemiGround: 0x3b0f6b,
  /** Tube colours cycled along the path and the island rim. */
  tubes: [0x00e5ff, 0xff2bd6, 0x8b5cf6, 0x3b82f6],
  /** Dim grid drawn on the interior hex edges. */
  grid: 0x5b3fd6,
} as const;

interface Fit {
  /** Uniform scale multiplier. */
  s: number;
  /** Extra height (the GLB origins differ: some sink below y=0, some must hover). */
  lift: number;
}

// Only models that differ from the default; derived from each GLB's measured bounding box.
const FIT: Record<string, Fit> = {
  [glb('ac-stacked')]: { s: 1.2, lift: 0.64 },
  [glb('air-conditioner-wide')]: { s: 1.1, lift: 0.31 },
  [glb('antenna-dish')]: { s: 1.2, lift: 0.43 },
  [glb('computer')]: { s: 1.4, lift: 0 },
  [glb('tv-wide')]: { s: 1.2, lift: 0.24 },
  [glb('tank')]: { s: 1.3, lift: 0.55 },
  [glb('turret-gun')]: { s: 1.3, lift: 0.01 },
  [glb('turret-gun-b')]: { s: 1.2, lift: 0.01 },
  [glb('turret-cannon')]: { s: 1.2, lift: 0.01 },
  [glb('lootbox')]: { s: 1.6, lift: 0 },
  // 6x6 footprint, base 2.15 below the origin: shrink to one hex and rest it on the tile.
  [glb('bar')]: { s: 0.34, lift: 0.73 },
  [glb('light-square')]: { s: 2.2, lift: 0.02 },
  [glb('streetlight')]: { s: 0.75, lift: 0.01 },
  [glb('robot-legs-gun')]: { s: 1.3, lift: 0 },
  [glb('robot-large')]: { s: 1.1, lift: 0 },
  [glb('robot-flying')]: { s: 0.8, lift: 0.6 },
  // Platforms are exported with the deck near y=0 and the body hanging 2.7-4.5 below. Towers use
  // layout scale 1.7 (x 0.3 = 0.51) and the lift rests the underside on the tile (-minY * 0.51);
  // the ring decks reuse the same fit with their own, larger layout scale.
  [glb('platform-a')]: { s: 0.3, lift: 1.4 },
  [glb('platform-b')]: { s: 0.3, lift: 1.84 },
};

export function cyberFitOf(model: string): Fit {
  return FIT[model] ?? { s: 1, lift: 0 };
}

/** Height of a platform's deck above the tile, for things standing on it. */
export const cyberDeckY = (model: string): number => cyberFitOf(model).lift + 0.05;

export const isCyberModel = (model: string): boolean => model.startsWith(`${BASE}/`);
