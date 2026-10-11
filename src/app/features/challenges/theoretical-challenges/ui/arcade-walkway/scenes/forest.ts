import { ART, SceneArt } from '../scene-types';

/** The scene of the MEADOW world (see its CREDITS.md in `forest/`). */
export const MEADOW_SCENE: SceneArt = {
  label: 'Pradera',
  description: 'Un sendero de día; los aldeanos hacen las preguntas.',
  backdrop: '#0b1214',
  layers: [
    { image: `${ART}/forest/background/layer-1.png`, depth: 1 },
    { image: `${ART}/forest/background/layer-2.png`, depth: 0.25 },
    { image: `${ART}/forest/background/layer-3.png`, depth: 0.45 },
    { image: `${ART}/forest/background/layer-4.png`, depth: 0.7 },
  ],
  characters: [1, 2, 3, 4].map(n => ({
    idle: { image: `${ART}/forest/characters/npc-${n}-idle.png`, frames: 4 },
    portrait: `${ART}/forest/portraits/npc-${n}.png`,
  })),
  charactersFaceRight: true,
  player: {
    idle: { image: `${ART}/forest/characters/player-idle.png`, frames: 4 },
    walk: { image: `${ART}/forest/characters/player-walk.png`, frames: 6 },
  },
  // The 48 px frames at twice the scale of the 324 px background.
  spriteSize: 29.6,
  // A pet pixel is 3 background pixels of the 324 px forest: 24 × 3 × 100 / 324.
  petSize: 22.2,
  floor: 11,
  door: null,
  sign: {
    board: '#7a4a2a',
    edge: '#2e1a0e',
    ink: '#fff4d6',
    accent: '#ffd166',
    accentInk: '#2e1a0e',
    // The wooden board and the parchment ribbon, drawn for this scene.
    art: {
      board: `${ART}/forest/props/sign-board.png`,
      boardSlice: 12,
      ribbon: `${ART}/forest/props/sign-ribbon.png`,
      ribbonSlice: 20,
    },
  },
  props: {
    // One art pixel is 2 background pixels of the 324 px forest, as the characters': 100 / 324 × 2.
    pixel: 0.617,
    chestClosed: `${ART}/forest/props/chest-closed.png`,
    chestOpen: `${ART}/forest/props/chest-open.png`,
    plank: `${ART}/forest/props/plank.png`,
    bottle: `${ART}/forest/props/bottle.png`,
    anchor: `${ART}/forest/props/anchor.png`,
    box: `${ART}/forest/props/box.png`,
    barrel: `${ART}/forest/props/barrel.png`,
  },
  terrain: {
    // Each question stands on a platform of 0 to 2 levels: a flat step, a low one and a high one.
    pattern: [0, 1, 2, 1, 0],
    // A level is one 32 px tile: 32 × 100 / 324 × 2.
    levelStep: 19.7,
    platformTop: `${ART}/forest/props/platform-top.png`,
    platformFill: `${ART}/forest/props/platform-fill.png`,
    platformTopLeft: `${ART}/forest/props/platform-top-left.png`,
    platformTopRight: `${ART}/forest/props/platform-top-right.png`,
    platformLeft: `${ART}/forest/props/platform-left.png`,
    platformRight: `${ART}/forest/props/platform-right.png`,
    ladder: `${ART}/forest/props/ladder.png`,
    ladderWidth: 14,
    // The stream: the water surface over a deep teal, the dark of the forest above it in a pit.
    pit: {
      surface: `${ART}/forest/props/pit-surface.png`,
      sparkle: `${ART}/forest/props/pit-sparkle.png`,
      top: '#4a8c93',
      bottom: '#173c45',
      above: '#16241f',
    },
  },
  finale: {
    image: `${ART}/forest/props/finale.png`,
    // The 80 px house at 2 background pixels per art pixel: 80 × 100 / 324 × 2.
    size: 49.4,
    // The house stands on the floor line, so nothing goes under it.
    sink: 0,
    // The house stands on the ground, like a big door.
    deckLevel: 0,
    // The house starts at its left wall, and the player submits at its door, in the middle.
    deckFrom: 0,
    helmAt: 0.5,
  },
};
