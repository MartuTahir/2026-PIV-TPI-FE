import type { Biome as WorldBiome } from '../../domain/world-gen/world-types';

/**
 * What each biome of the 3D world makes of the card of its islands: the material it is cut from,
 * the outline of the slab, the fringe that grows or hangs on its top edge, an effect that moves
 * over it and a glow. The card paints all of it from CSS custom properties, so the same card is a
 * wooden board in the meadow, a block of ice in the snow and a neon panel in the cyberpunk.
 *
 * TODO(ui-kit#340): literal colours and drawings, kept here until the kit takes a tone from its
 * caller.
 */
export interface IslandTheme {
  /** Outline of the slab, a CSS `polygon()`. */
  jag: string;
  /** The rim around the face: a CSS background. */
  rim: string;
  /** The face of the slab: a list of CSS background layers. */
  face: string;
  /** The fringe along the top edge: grass, icicles, drips... as the SVG of a tile that repeats. */
  fringe?: string;
  /** The effect over the face: a list of CSS background layers, and the animation that moves it. */
  fx?: string;
  fxAnim?: string;
  /** How visible the effect is, from 0 to 1 (all of it when not set). */
  fxOpacity?: string;
  /** The colour of the light around the slab. */
  glow?: string;
}

const svgUrl = (svg: string): string => `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;

const GRAIN = svgUrl(
  `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .2  0 0 0 0 .17  0 0 0 0 .13  .9 0 0 0 -.36'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`,
);

/** A light ray from the top that gives volume to any material. */
const RAY = 'linear-gradient(180deg, rgba(255, 255, 255, 0.2), transparent 24%)';

/** The slab chipped at the edges, like a piece of rock. */
const CHIPPED = `polygon(0 14px, 9px 4px, 22px 7px, 14% 0, 31% 5px, 47% 1px, 63% 6px, 79% 0, calc(100% - 20px) 5px, calc(100% - 8px) 3px, 100% 16px, calc(100% - 3px) 38%, 100% 60%, calc(100% - 5px) 82%, calc(100% - 7px) calc(100% - 12px), calc(100% - 22px) 100%, 82% calc(100% - 4px), 61% 100%, 40% calc(100% - 5px), 21% 100%, 9px calc(100% - 6px), 0 calc(100% - 16px), 4px 62%, 0 40%, 5px 22%)`;

/** A board with its corners cut. */
const BOARD = `polygon(0 12px, 12px 0, calc(100% - 12px) 0, 100% 12px, 100% calc(100% - 12px), calc(100% - 12px) 100%, 12px 100%, 0 calc(100% - 12px))`;

/** A plate of a ship or a screen, with big cut corners and a notch. */
const PLATE = `polygon(0 18px, 18px 0, 38% 0, calc(38% + 8px) 6px, calc(62% - 8px) 6px, 62% 0, calc(100% - 18px) 0, 100% 18px, 100% calc(100% - 18px), calc(100% - 18px) 100%, calc(62% + 8px) 100%, 62% calc(100% - 6px), calc(38% - 8px) calc(100% - 6px), 38% 100%, 18px 100%, 0 calc(100% - 18px))`;

/** Ice: a block cut in sharp facets. */
const FACETED = `polygon(0 20px, 14px 6px, 9% 12px, 22% 0, 36% 8px, 52% 1px, 68% 9px, 84% 0, calc(100% - 14px) 8px, 100% 22px, calc(100% - 4px) 46%, 100% 70%, calc(100% - 12px) calc(100% - 8px), 88% 100%, 70% calc(100% - 8px), 50% 100%, 30% calc(100% - 9px), 12% 100%, 8px calc(100% - 10px), 0 calc(100% - 22px), 5px 55%, 0 38%)`;

/** Rock torn by lava or a rusty plate torn by the years. */
const TORN = `polygon(0 10px, 8px 3px, 20px 9px, 11% 1px, 27% 8px, 40% 0, 55% 7px, 70% 1px, 86% 8px, calc(100% - 12px) 2px, 100% 14px, calc(100% - 6px) 30%, 100% 52%, calc(100% - 8px) 74%, 100% calc(100% - 10px), calc(100% - 16px) 100%, 90% calc(100% - 7px), 72% 100%, 55% calc(100% - 8px), 36% 100%, 19% calc(100% - 6px), 9px 100%, 0 calc(100% - 14px), 6px 70%, 0 48%, 5px 26%)`;

/** Where the fringe sits on the top edge and how wide the tile that repeats is. */
const FRINGE_BOX: Readonly<
  Partial<Record<WorldBiome, { top: string; height: string; tile: string }>>
> = {
  meadow: { top: '-0.9rem', height: '1.2rem', tile: '6rem' },
  desert: { top: '0.45rem', height: '0.8rem', tile: '3rem' },
  snow: { top: '-0.5rem', height: '2.3rem', tile: '8rem' },
  lava: { top: '0.1rem', height: '1.8rem', tile: '9rem' },
  japan: { top: '-0.35rem', height: '1.1rem', tile: '2.4rem' },
  zombie: { top: '0.1rem', height: '1.9rem', tile: '9rem' },
  cyberpunk: { top: '0.05rem', height: '0.5rem', tile: '5rem' },
};

export const THEMES: Readonly<Record<WorldBiome, IslandTheme>> = {
  // A signboard of planks of wood, with grass growing on its top edge.
  meadow: {
    jag: BOARD,
    rim: 'linear-gradient(180deg, #5a3d22, #36230f)',
    face: `${RAY}, repeating-linear-gradient(90deg, rgba(40, 22, 8, 0.4) 0 2px, transparent 2px 9rem), ${GRAIN} 0 0 / 180px 180px, repeating-linear-gradient(4deg, #c9a06a 0 7px, #b98a55 7px 11px, #d0a972 11px 17px)`,
    fringe: `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 30' preserveAspectRatio='none'><g stroke='#2a5d1a' stroke-width='1.6' stroke-linejoin='round'><path d='M0 30L3 14L7 30L12 6L17 30L23 12L28 30L34 3L40 30L46 11L51 30L57 5L63 30L69 12L74 30L80 4L86 30L92 10L97 30Z' fill='#5fae3a'/><path d='M5 30L9 18L13 30L26 30L30 19L34 30L48 30L52 17L56 30L72 30L76 18L80 30L90 30L94 20L98 30Z' fill='#8fd45a'/></g></svg>`,
  },

  // A tablet of sandstone with a carved band and sand in the wind.
  desert: {
    jag: CHIPPED,
    rim: 'linear-gradient(160deg, #b98a3e, #8a6226 45%, #5e4118)',
    face: `${RAY}, repeating-linear-gradient(0deg, rgba(120, 80, 20, 0.16) 0 1px, transparent 1px 22px), ${GRAIN} 0 0 / 180px 180px, linear-gradient(170deg, #f4e3b6, #ecd8a6 50%, #d9bd82)`,
    fringe: `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 14' preserveAspectRatio='none'><rect width='48' height='14' fill='#c9a35c'/><path d='M0 2H48M0 12H48' stroke='#8a6226' stroke-width='1.2'/><path d='M2 11V3H10V9H5V6H8M14 11V3H22V9H17V6H20M26 11V3H34V9H29V6H32M38 11V3H46V9H41V6H44' fill='none' stroke='#8a6226' stroke-width='1.4'/></svg>`,
  },

  // A block of ice, with snow piled on the top and icicles hanging from it.
  snow: {
    jag: FACETED,
    rim: 'linear-gradient(160deg, #cfeaff, #7fb8e4 50%, #4a86b8)',
    face: `${RAY}, repeating-linear-gradient(115deg, rgba(255, 255, 255, 0.38) 0 3px, transparent 3px 30px), linear-gradient(165deg, #f6fcff, #d6ecfa 50%, #b3d8f0)`,
    fringe: `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 40' preserveAspectRatio='none'><path d='M0 14Q6 2 14 10T30 8T46 12T62 6T80 11T100 9V18H0Z' fill='#ffffff' stroke='#9ccaf0' stroke-width='1.4'/><g fill='#e4f4ff' stroke='#7fb4dc' stroke-width='1.2' stroke-linejoin='round'><path d='M6 16L11 34L16 16Z'/><path d='M26 14L29 26L34 14Z'/><path d='M44 16L49 38L54 16Z'/><path d='M66 14L70 28L75 14Z'/><path d='M84 15L88 31L93 15Z'/></g></svg>`,
    fx: 'repeating-linear-gradient(115deg, rgba(255, 255, 255, 0.5) 0 2px, transparent 2px 36px)',
    fxAnim: 'island-fx-glint',
    glow: 'rgba(130, 200, 255, 0.55)',
  },

  // Black volcanic glass with veins of lava that beat, and lava dripping from its edge.
  lava: {
    jag: TORN,
    rim: 'linear-gradient(180deg, #ffb347, #ff6a00 40%, #b32a00)',
    face: `${RAY.replace('0.2', '0.07')}, ${GRAIN} 0 0 / 180px 180px, linear-gradient(170deg, #3a2725, #241716 55%, #130b0b)`,
    fringe: `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 34' preserveAspectRatio='none'><path d='M0 0H100V6C96 6 96 20 92 20S88 6 84 6H72C68 6 68 30 64 30S60 6 56 6H44C40 6 40 16 36 16S32 6 28 6H16C12 6 12 26 8 26S4 6 0 6Z' fill='#ff7a1a' stroke='#a63a00' stroke-width='1.4' stroke-linejoin='round'/><path d='M7 8V22M63 8V26M35 8V13' stroke='#ffd27a' stroke-width='1.6' stroke-linecap='round'/></svg>`,
    fx:
      svgUrl(
        `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 90' preserveAspectRatio='none'><g fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M6 74L40 54L70 62L106 30L140 46L172 18L204 36L236 14M70 62L84 82M140 46L152 70M172 18L186 4' stroke='#ff7a1a' stroke-width='6' opacity='.35'/><path d='M6 74L40 54L70 62L106 30L140 46L172 18L204 36L236 14M70 62L84 82M140 46L152 70M172 18L186 4' stroke='#ffb347' stroke-width='2.2'/></g></svg>`,
      ) + ' 0 0 / 100% 100% no-repeat',
    fxAnim: 'island-fx-pulse',
    fxOpacity: '0.5',
    glow: 'rgba(255, 110, 20, 0.6)',
  },

  // A panel of a spaceship: a grid, stars that twinkle, cut corners and a violet edge.
  space: {
    jag: PLATE,
    rim: 'linear-gradient(90deg, #7b6bff, #c8c2ff 50%, #7b6bff)',
    face: `${RAY.replace('0.2', '0.1')}, linear-gradient(rgba(155, 150, 255, 0.12) 1px, transparent 1px) 0 0 / 100% 1.6rem, linear-gradient(90deg, rgba(155, 150, 255, 0.1) 1px, transparent 1px) 0 0 / 1.6rem 100%, linear-gradient(170deg, #25215a, #14113a 55%, #0a0820)`,
    fx: 'radial-gradient(circle at 12% 30%, #fff 0 1px, transparent 2px), radial-gradient(circle at 34% 72%, #cfc9ff 0 1.2px, transparent 2.2px), radial-gradient(circle at 58% 24%, #fff 0 1px, transparent 2px), radial-gradient(circle at 76% 64%, #fff 0 1.4px, transparent 2.4px), radial-gradient(circle at 90% 22%, #cfc9ff 0 1px, transparent 2px)',
    fxAnim: 'island-fx-twinkle',
    glow: 'rgba(140, 130, 255, 0.55)',
  },

  // Red lacquered wood with a gold edge, under a roof of tiles.
  japan: {
    jag: BOARD,
    rim: 'linear-gradient(160deg, #f6d070, #d19a2a 50%, #8a5a0a)',
    face: `${RAY}, repeating-linear-gradient(90deg, rgba(60, 0, 8, 0.28) 0 2px, transparent 2px 7rem), ${GRAIN} 0 0 / 180px 180px, linear-gradient(170deg, #c9303c, #a3202c 55%, #781420)`,
    fringe: `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 20' preserveAspectRatio='none'><path d='M0 4a10 10 0 0 0 20 0a10 10 0 0 0 20 0V0H0Z' fill='#2a2018' stroke='#e6b64a' stroke-width='1.6'/><path d='M0 4a10 10 0 0 0 20 0a10 10 0 0 0 20 0' fill='none' stroke='#8a5a0a' stroke-width='1' transform='translate(0 3)'/></svg>`,
  },

  // A rusty plate with green slime dripping from it.
  zombie: {
    jag: TORN,
    rim: 'linear-gradient(160deg, #6e8a34, #3c4a1c 55%, #232c10)',
    face: `${RAY.replace('0.2', '0.08')}, radial-gradient(circle at 18% 78%, rgba(150, 90, 30, 0.35), transparent 40%), radial-gradient(circle at 84% 30%, rgba(90, 60, 20, 0.35), transparent 38%), ${GRAIN} 0 0 / 180px 180px, linear-gradient(170deg, #6b7a4a, #4a5634 55%, #2f3820)`,
    fringe: `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 34' preserveAspectRatio='none'><path d='M0 0H100V7C97 7 97 24 93 24S89 7 86 7H74C70 7 70 32 66 32S62 7 58 7H46C42 7 42 18 38 18S34 7 30 7H18C14 7 14 28 10 28S6 7 3 7H0Z' fill='#8fd62a' stroke='#4a7a10' stroke-width='1.4' stroke-linejoin='round'/><circle cx='10' cy='24' r='2' fill='#d6f27a'/><circle cx='66' cy='28' r='2.2' fill='#d6f27a'/></svg>`,
    fx: 'radial-gradient(circle at 20% 110%, rgba(150, 255, 60, 0.35), transparent 55%), radial-gradient(circle at 85% 110%, rgba(150, 255, 60, 0.25), transparent 50%)',
    fxAnim: 'island-fx-pulse',
    glow: 'rgba(140, 230, 50, 0.45)',
  },

  // Weathered grey stone with a violet mist passing over it.
  cemetery: {
    jag: CHIPPED,
    rim: 'linear-gradient(160deg, #7a8095, #4b5163 55%, #2c303c)',
    face: `${RAY}, ${GRAIN} 0 0 / 180px 180px, linear-gradient(170deg, #c4cad8, #aeb5c4 50%, #8b92a4)`,
    fx: 'linear-gradient(90deg, transparent, rgba(190, 165, 255, 0.34), transparent) 0 100% / 200% 55% no-repeat',
    fxAnim: 'island-fx-mist',
    glow: 'rgba(170, 140, 255, 0.4)',
  },

  // A neon panel: a grid, scan lines moving down, and a glowing cyan and magenta edge.
  cyberpunk: {
    jag: PLATE,
    rim: 'linear-gradient(90deg, #00e5ff, #ff3df0)',
    face: `${RAY.replace('0.2', '0.08')}, linear-gradient(rgba(0, 229, 255, 0.1) 1px, transparent 1px) 0 0 / 100% 1.4rem, linear-gradient(90deg, rgba(255, 61, 240, 0.1) 1px, transparent 1px) 0 0 / 1.6rem 100%, linear-gradient(170deg, #1a1f52, #10143a 55%, #080a24)`,
    fringe: `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 10' preserveAspectRatio='none'><g stroke-linecap='round'><path d='M0 5H18L22 2H38L42 5H60' fill='none' stroke='#00e5ff' stroke-width='3' opacity='.35'/><path d='M0 5H18L22 2H38L42 5H60' fill='none' stroke='#00e5ff' stroke-width='1.4'/></g></svg>`,
    fx: 'repeating-linear-gradient(0deg, rgba(0, 229, 255, 0.09) 0 1px, transparent 1px 4px)',
    fxAnim: 'island-fx-scan',
    glow: 'rgba(255, 61, 240, 0.5)',
  },

  // Planks of old wood nailed together, with a border of twisted rope.
  pirate: {
    jag: BOARD,
    rim: 'repeating-linear-gradient(45deg, #e0bb78 0 4px, #8c6a30 4px 8px)',
    face: `${RAY}, radial-gradient(circle at 5% 12%, #2a1b0c 0 1.6px, transparent 2.4px), radial-gradient(circle at 95% 12%, #2a1b0c 0 1.6px, transparent 2.4px), radial-gradient(circle at 5% 88%, #2a1b0c 0 1.6px, transparent 2.4px), radial-gradient(circle at 95% 88%, #2a1b0c 0 1.6px, transparent 2.4px), repeating-linear-gradient(180deg, transparent 0 2.4rem, rgba(40, 24, 8, 0.5) 2.4rem calc(2.4rem + 2px)), ${GRAIN} 0 0 / 180px 180px, repeating-linear-gradient(3deg, #c39a60 0 8px, #b58a52 8px 12px, #cba56a 12px 18px)`,
  },
};

/**
 * The theme of a biome as CSS custom properties.
 * @param biome the biome of the unit in the 3D world
 * @returns the custom properties of the slab of its card
 */
export function islandThemeStyle(biome: WorldBiome): Record<string, string> {
  const theme = THEMES[biome];
  return {
    '--jag': theme.jag,
    '--rim': theme.rim,
    '--face': theme.face,
    '--fringe': theme.fringe ? svgUrl(theme.fringe) : 'none',
    '--fringe-top': FRINGE_BOX[biome]?.top ?? '0',
    '--fringe-h': FRINGE_BOX[biome]?.height ?? '0',
    '--fringe-w': FRINGE_BOX[biome]?.tile ?? '6rem',
    '--fx': theme.fx ?? 'none',
    '--fx-anim': theme.fxAnim ?? 'none',
    '--fx-opacity': theme.fxOpacity ?? '1',
    '--glow': theme.glow ?? 'transparent',
  };
}
