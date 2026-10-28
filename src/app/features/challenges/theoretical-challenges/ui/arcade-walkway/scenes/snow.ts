import { ART, SceneArt } from '../scene-types';

/** The scene of the SNOW world (see its CREDITS.md in `snow/`). */
export const SNOW_SCENE: SceneArt = {
  key: 'SNOW',
  backdrop: '#e6edf3',
  layers: [
    { image: `${ART}/snow/background/layer-1.png`, depth: 0.05 },
    { image: `${ART}/snow/background/layer-2.png`, depth: 0.15 },
    { image: `${ART}/snow/background/layer-3.png`, depth: 0.35 },
    { image: `${ART}/snow/background/layer-4.png`, depth: 0.6 },
    // The floor layer: depth 1, so the platforms stand on the ground at the same speed.
    { image: `${ART}/snow/background/layer-5.png`, depth: 1 },
  ],
  characters: [1, 2, 3].map(n => ({
    idle: { image: `${ART}/snow/characters/npc-${n}-idle.png`, frames: 4 },
    portrait: `${ART}/snow/portraits/npc-${n}.png`,
  })),
  charactersFaceRight: false,
  // The penguin, for a student without a pet.
  player: {
    idle: { image: `${ART}/snow/characters/player-idle.png`, frames: 4 },
    walk: { image: `${ART}/snow/characters/player-walk.png`, frames: 4 },
  },
  // The 112 px frames at the scale of the 324 px background; the pets in them, 4 times as big.
  spriteSize: 34.6,
  // A pet pixel is 4 background pixels of the 324 px snow: 24 × 4 × 100 / 324.
  petSize: 29.6,
  floor: 11.1,
  door: null,
  sign: {
    board: '#e4f4ff',
    edge: '#2c5e8a',
    ink: '#12304d',
    // Dark ink on a light board: the outline is the snow, not the dark border.
    outline: '#e4f4ff',
    accent: '#1b5c9e',
    accentInk: '#ffffff',
    // The snow board and the blue ribbon, drawn for this world (see its CREDITS.md).
    art: {
      board: `${ART}/snow/props/sign-board.png`,
      boardSlice: 12,
      ribbon: `${ART}/snow/props/sign-ribbon.png`,
      ribbonSlice: 20,
      // The ink of the title on the ribbon and its outline, for the contrast the art does not give.
      ribbonInk: '#ffffff',
      ribbonOutline: '#10141c',
    },
  },
  props: {
    // Two background pixels of the 324 px snow: 100 / 324 × 2.
    pixel: 0.617,
    chestClosed: `${ART}/snow/props/chest-closed.png`,
    chestOpen: `${ART}/snow/props/chest-open.png`,
    plank: `${ART}/snow/props/plank.png`,
    bottle: `${ART}/snow/props/bottle.png`,
    anchor: `${ART}/snow/props/anchor.png`,
    box: `${ART}/snow/props/box.png`,
    barrel: `${ART}/snow/props/barrel.png`,
  },
  terrain: {
    // Each question stands on a platform of 0 to 2 levels: a flat step, a low one and a high one.
    pattern: [0, 1, 2, 1, 0],
    // A level is one 32 px tile: 32 × 100 / 324 × 2.
    levelStep: 19.75,
    platformTop: `${ART}/snow/props/platform-top.png`,
    platformFill: `${ART}/snow/props/platform-fill.png`,
    platformTopLeft: `${ART}/snow/props/platform-top-left.png`,
    platformTopRight: `${ART}/snow/props/platform-top-right.png`,
    platformLeft: `${ART}/snow/props/platform-left.png`,
    platformRight: `${ART}/snow/props/platform-right.png`,
    ladder: `${ART}/snow/props/ladder.png`,
    ladderWidth: 14,
    // The icy water: the sea of the pirate island recolored to ice, with the sky's white above it.
    pit: {
      surface: `${ART}/snow/props/pit-surface.png`,
      sparkle: `${ART}/snow/props/pit-sparkle.png`,
      top: '#7fb6d4',
      bottom: '#1d3f5c',
      above: '#e6edf3',
    },
  },
  finale: {
    image: `${ART}/snow/props/finale.png`,
    // The 96 px igloo at one background pixel per 0.617 cqh: 96 × 100 / 324 × 2.
    size: 59.3,
    // The igloo stands on the ground, so it does not sink.
    sink: 0,
    // Ground level: the player walks onto the igloo's base, like the door.
    deckLevel: 0,
    // The deck starts at the left edge of the base; the player submits at the entrance (48 of 96 px).
    deckFrom: 0.05,
    helmAt: 0.5,
  },
};
