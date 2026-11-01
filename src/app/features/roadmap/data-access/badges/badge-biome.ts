import type { Biome } from '../roadmap/biomes';

/** The look of the stage a badge is celebrated on, as CSS custom properties. */
export type BiomeStyle = Readonly<Record<string, string>>;

/** How the little specks around the badge move: up like embers or sparks, or down like snow. */
export type BiomeMotion = 'rise' | 'fall';

interface BiomeLook {
  /** Sky or water behind the island. */
  scene: string;
  /** Top, border and edge of the hexagon tile the badge stands on. */
  top: readonly [string, string];
  rim: string;
  side: readonly [string, string];
  /** Rings that spread on the water, and the specks. */
  ripple: string;
  mote: readonly [string, string];
  motion: BiomeMotion;
  /** Extra layers over the scene (stars, a grid) and a glow on the tile rim. */
  fx?: string;
  glow?: string;
}

/** The card around the stage: a deep shade of the biome with a lighter frame, light text on it. */
const PANELS: Readonly<Record<Biome, { panel: readonly [string, string]; frame: string }>> = {
  Forest: { panel: ['#27472f', '#16301f'], frame: '#8aa84a' },
  Desert: { panel: ['#6d4c22', '#463014'], frame: '#e8be62' },
  Sandstone: { panel: ['#6f3b22', '#481f10'], frame: '#ec9f66' },
  Snow: { panel: ['#33597a', '#203c57'], frame: '#d8ecf9' },
  Nether: { panel: ['#3c1611', '#1a0807'], frame: '#ff7a33' },
  Space: { panel: ['#221a5e', '#0b0826'], frame: '#9a96ff' },
  Japan: { panel: ['#5d3047', '#381c2b'], frame: '#ffbfd0' },
  Cyberpunk: { panel: ['#170c33', '#070a1c'], frame: '#00e5ff' },
  Zombie: { panel: ['#2e4127', '#161f13'], frame: '#a4d870' },
  Cemetery: { panel: ['#3d4250', '#1e2129'], frame: '#b4bbcf' },
  pirate: { panel: ['#1d4d6b', '#0f2f40'], frame: '#e2b45e' },
};

const RADIAL = 'radial-gradient(90% 80% at 50% 62%,';

/** One palette per biome the teacher can give a unit, as the 3D world has them. */
const LOOKS: Readonly<Record<Biome, BiomeLook>> = {
  Forest: {
    scene: `${RADIAL} #3f8f5a, #1f5a36 78%)`,
    top: ['#a3b83a', '#7a9a4a'],
    rim: '#5a7a2c',
    side: ['#7a5a3a', '#4e3722'],
    ripple: 'rgba(255, 255, 255, 0.35)',
    mote: ['#f0d27a', '#ffffff'],
    motion: 'rise',
  },
  Desert: {
    scene: `${RADIAL} #f1d28d, #d9a95a 80%)`,
    top: ['#f2d38a', '#dcb061'],
    rim: '#c79a4c',
    side: ['#a9773e', '#7a5428'],
    ripple: 'rgba(255, 240, 200, 0.6)',
    mote: ['#fff3c4', '#ffffff'],
    motion: 'rise',
  },
  Sandstone: {
    scene: `${RADIAL} #e49a62, #b3643a 80%)`,
    top: ['#ecb07a', '#d98f5a'],
    rim: '#bf7444',
    side: ['#8f4f2c', '#5f3219'],
    ripple: 'rgba(255, 220, 180, 0.5)',
    mote: ['#ffd9a8', '#ffffff'],
    motion: 'rise',
  },
  Snow: {
    scene: `${RADIAL} #e2f1fb, #8fb8d6 82%)`,
    top: ['#ffffff', '#e6f1f8'],
    rim: '#bcd4e4',
    side: ['#a9c5db', '#6f93ad'],
    ripple: 'rgba(255, 255, 255, 0.8)',
    mote: ['#ffffff', '#d6ecff'],
    motion: 'fall',
  },
  Nether: {
    scene: `${RADIAL} #7a2214, #2e0d0a 82%)`,
    top: ['#5a4a50', '#3b2f33'],
    rim: '#2a2024',
    side: ['#2a1d20', '#140c0e'],
    ripple: 'rgba(255, 120, 60, 0.55)',
    mote: ['#ff8a3d', '#ffd27a'],
    motion: 'rise',
    glow: '0 0 12px #ff6a2a',
  },
  Space: {
    scene: `${RADIAL} #251a5c, #07061c 82%)`,
    top: ['#8f8eb0', '#6b6a8a'],
    rim: '#4d4c6a',
    side: ['#3b3a55', '#201f33'],
    ripple: 'rgba(160, 150, 255, 0.5)',
    mote: ['#ffffff', '#b9b4ff'],
    motion: 'rise',
    fx: [
      'radial-gradient(circle at 20% 25%, #fff 0 1px, transparent 2px)',
      'radial-gradient(circle at 75% 18%, #fff 0 1.5px, transparent 2px)',
      'radial-gradient(circle at 60% 40%, #cfc9ff 0 1px, transparent 2px)',
      'radial-gradient(circle at 12% 70%, #fff 0 1px, transparent 2px)',
      'radial-gradient(circle at 88% 62%, #fff 0 1.5px, transparent 2px)',
    ].join(', '),
  },
  Japan: {
    scene: `${RADIAL} #f6dbe3, #d98aa3 82%)`,
    top: ['#a3b83a', '#7a9a4a'],
    rim: '#5a7a2c',
    side: ['#7a5a3a', '#4e3722'],
    ripple: 'rgba(255, 255, 255, 0.6)',
    mote: ['#ffb7c9', '#ffffff'],
    motion: 'fall',
  },
  Cyberpunk: {
    scene: `${RADIAL} #1b0b3a, #070a1c 82%)`,
    top: ['#2a3358', '#1a2140'],
    rim: '#0f152e',
    side: ['#0d1124', '#06081a'],
    ripple: 'rgba(0, 229, 255, 0.55)',
    mote: ['#00e5ff', '#ff3df0'],
    motion: 'rise',
    fx: [
      'linear-gradient(rgba(0, 229, 255, 0.14) 1px, transparent 1px) 0 0 / 100% 1.4rem',
      'linear-gradient(90deg, rgba(255, 61, 240, 0.12) 1px, transparent 1px) 0 0 / 1.6rem 100%',
    ].join(', '),
    glow: '0 0 14px #00e5ff, 0 0 26px rgba(255, 61, 240, 0.7)',
  },
  Zombie: {
    scene: `${RADIAL} #3f5a35, #18241a 82%)`,
    top: ['#7f8f5a', '#5f7040'],
    rim: '#44532c',
    side: ['#4a4636', '#2a2820'],
    ripple: 'rgba(150, 220, 120, 0.4)',
    mote: ['#b6f07a', '#e0ffb0'],
    motion: 'rise',
  },
  Cemetery: {
    scene: `${RADIAL} #565d70, #272b38 82%)`,
    top: ['#9ca1ab', '#7f8591'],
    rim: '#5f6571',
    side: ['#4a4f5a', '#2f333c'],
    ripple: 'rgba(220, 225, 255, 0.4)',
    mote: ['#dfe4ff', '#ffffff'],
    motion: 'rise',
  },
  pirate: {
    scene: `${RADIAL} #4fb3cf, #1f6f95 80%)`,
    top: ['#b98a52', '#9a6a3a'],
    rim: '#7a5028',
    side: ['#5a3b1e', '#37210f'],
    ripple: 'rgba(255, 255, 255, 0.55)',
    mote: ['#f0d27a', '#ffffff'],
    motion: 'rise',
  },
};

/**
 * The stage of a badge in the biome of the unit its node belongs to. A badge that is not tied to a
 * node, or whose unit has no biome, gets the forest the 3D world starts in.
 * @param biome the biome of the unit, when known
 * @returns CSS custom properties for the scene, the island tile and the specks
 */
export function biomeStyle(biome?: Biome): BiomeStyle {
  const look = LOOKS[biome ?? 'Forest'] ?? LOOKS.Forest;
  const card = PANELS[biome ?? 'Forest'] ?? PANELS.Forest;
  return {
    '--panel-1': card.panel[0],
    '--panel-2': card.panel[1],
    '--frame': card.frame,
    '--scene': look.scene,
    '--scene-fx': look.fx ?? 'none',
    '--top-1': look.top[0],
    '--top-2': look.top[1],
    '--rim': look.rim,
    '--rim-glow': look.glow ?? 'none',
    '--side-1': look.side[0],
    '--side-2': look.side[1],
    '--ripple': look.ripple,
    '--mote': look.mote[0],
    '--mote-2': look.mote[1],
    '--mote-from': look.motion === 'fall' ? '88%' : '30%',
  };
}

/**
 * How the specks around the badge move in a biome: they fall in the snow and with the cherry
 * blossoms, and rise everywhere else.
 * @param biome the biome of the unit, when known
 * @returns the motion
 */
export function biomeMotion(biome?: Biome): BiomeMotion {
  return (LOOKS[biome ?? 'Forest'] ?? LOOKS.Forest).motion;
}
