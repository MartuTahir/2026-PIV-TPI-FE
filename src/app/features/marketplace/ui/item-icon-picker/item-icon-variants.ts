import type { ItemKind } from '@2026-p4-fe/ui';

import { KIT_SPRITES, SpriteLayer } from './item-icon-sprites';

// Colour variants of the kit item sprites a professor can pick for an item.
// TODO(ui-kit#157): move these palettes into GenericItemIcon as a `variant` input.

/** Item kinds that offer colour variants. */
export type VariantKind = 'chest' | 'heart' | 'shield' | 'xp-boost' | 'coins-boost';

/** Four shades of one hue, darkest first. */
type Shades = readonly [string, string, string, string];

/**
 * Gem and liquid palettes shared by hearts, shields and boosts: each one repaints the part of the
 * sprite that carries the colour (the heart, the shield's gem, the potion's liquid).
 */
const SHARED_PALETTES: Readonly<Record<string, Shades>> = {
  ruby: ['#4a0710', '#9e1424', '#d62c2c', '#ff7a7a'],
  rose: ['#5a0b3a', '#a81d6b', '#e84a9a', '#ff9ccf'],
  amber: ['#6b2f05', '#b8650f', '#f2a12a', '#ffe08a'],
  gold: ['#6b4a05', '#b8860b', '#f4cc48', '#fff2a8'],
  emerald: ['#0b3b22', '#17784a', '#2bc27a', '#9cf5c4'],
  turquoise: ['#063c45', '#0f7f8f', '#26c2cf', '#a6f3f7'],
  sapphire: ['#072e59', '#146d9b', '#2a97cf', '#7fd0f5'],
  amethyst: ['#2e0b4a', '#6a1f9e', '#a855f7', '#e0b8ff'],
  frost: ['#2b5a7a', '#6fa8cc', '#b8e3f7', '#f4fbff'],
  obsidian: ['#08060c', '#2a1f3a', '#5e2a99', '#a24bff'],
  neon: ['#0d1128', '#1a8fa8', '#2ef2ff', '#d6fdff'],
  silver: ['#3a3f46', '#7d8796', '#c9d1dc', '#ffffff'],
};

/** Which shade each kit colour takes; the `classic` variant keeps the kit sprite untouched. */
interface ShadedKind {
  readonly roles: Readonly<Record<string, number>>;
  /** Shared palette that looks like the kit colours, left out so two options do not look the same. */
  readonly twin?: string;
}

const SHADED_KINDS: Readonly<Record<Exclude<VariantKind, 'chest'>, ShadedKind>> = {
  heart: {
    roles: { '#430505': 0, '#d62c2c': 2, '#ffe2e2': 3 },
    twin: 'ruby',
  },
  shield: {
    roles: {
      '#072e59': 0,
      '#0b3564': 0,
      '#146d9b': 1,
      '#1a5fb9': 1,
      '#2a97cf': 2,
      '#3fafe9': 3,
      '#39b3d3': 3,
    },
    twin: 'sapphire',
  },
  'xp-boost': {
    roles: { '#53106b': 0, '#a221b5': 1, '#da3ed9': 2, '#f451dd': 3 },
  },
  'coins-boost': {
    roles: { '#944712': 0, '#de9135': 1, '#f4cc48': 2, '#ffef58': 3 },
    twin: 'gold',
  },
};

/** Colour roles of the kit chest: its wood and its metal trim. */
type ChestRole = 'trimDark' | 'woodDark' | 'shine' | 'woodDeep' | 'wood' | 'trim' | 'lock';

const CHEST_ROLES: Readonly<Record<string, ChestRole>> = {
  '#a6600e': 'trimDark',
  '#7a2206': 'woodDark',
  '#ffe338': 'shine',
  '#671c05': 'woodDeep',
  '#942c0e': 'wood',
  '#fbbd1c': 'trim',
  '#e9710e': 'lock',
};

type ChestPalette = Readonly<Record<ChestRole, string>>;

/** Chest designs; `oak` keeps the kit colours. */
const CHEST_DESIGNS: Readonly<Record<string, ChestPalette>> = {
  oak: {
    wood: '#942c0e',
    woodDark: '#7a2206',
    woodDeep: '#671c05',
    trim: '#fbbd1c',
    trimDark: '#a6600e',
    shine: '#ffe338',
    lock: '#e9710e',
  },
  iron: {
    wood: '#7b4a2a',
    woodDark: '#5a3420',
    woodDeep: '#3f2416',
    trim: '#9aa3ad',
    trimDark: '#5c636b',
    shine: '#dfe5ea',
    lock: '#4a5058',
  },
  pirate: {
    wood: '#5d4a3a',
    woodDark: '#43352a',
    woodDeep: '#2e241c',
    trim: '#b8793a',
    trimDark: '#7a4e24',
    shine: '#e2b06f',
    lock: '#3a2a1a',
  },
  ebony: {
    wood: '#2e2a38',
    woodDark: '#1f1c27',
    woodDeep: '#15131b',
    trim: '#c9d1dc',
    trimDark: '#7d8796',
    shine: '#ffffff',
    lock: '#6b7480',
  },
  emerald: {
    wood: '#1f7a4d',
    woodDark: '#145537',
    woodDeep: '#0d3b26',
    trim: '#e3c76a',
    trimDark: '#8f7a35',
    shine: '#fff2b0',
    lock: '#2bd27f',
  },
  crystal: {
    wood: '#3fa7d6',
    woodDark: '#2b7fa8',
    woodDeep: '#1e5d7d',
    trim: '#e6f6ff',
    trimDark: '#8fc4dd',
    shine: '#ffffff',
    lock: '#9fe3ff',
  },
  frost: {
    wood: '#a9d6f0',
    woodDark: '#7fb5d6',
    woodDeep: '#5a90b3',
    trim: '#f4fbff',
    trimDark: '#9cc0d6',
    shine: '#ffffff',
    lock: '#4a86b0',
  },
  arcane: {
    wood: '#4b2a7a',
    woodDark: '#351d57',
    woodDeep: '#24133c',
    trim: '#c58cff',
    trimDark: '#7a4fb3',
    shine: '#f0dcff',
    lock: '#ff7ce6',
  },
  obsidian: {
    wood: '#1b1626',
    woodDark: '#110e18',
    woodDeep: '#08060c',
    trim: '#a24bff',
    trimDark: '#5e2a99',
    shine: '#e2b8ff',
    lock: '#ff4bd8',
  },
  dragon: {
    wood: '#a3161a',
    woodDark: '#741012',
    woodDeep: '#4d0a0c',
    trim: '#ffcc33',
    trimDark: '#b07a10',
    shine: '#fff1a8',
    lock: '#ff7a1a',
  },
  lava: {
    wood: '#2a1a1a',
    woodDark: '#1a0f0f',
    woodDeep: '#0f0808',
    trim: '#ff6a1a',
    trimDark: '#b33a0a',
    shine: '#ffd166',
    lock: '#ffb800',
  },
  neon: {
    wood: '#141a3a',
    woodDark: '#0d1128',
    woodDeep: '#070a18',
    trim: '#2ef2ff',
    trimDark: '#1a8fa8',
    shine: '#d6fdff',
    lock: '#ff2ea6',
  },
  royal: {
    wood: '#e8e2d0',
    woodDark: '#c4bca4',
    woodDeep: '#9d957e',
    trim: '#e4ae39',
    trimDark: '#9a7120',
    shine: '#fff4c2',
    lock: '#b8860b',
  },
};

/** Highest sprite tier the kit draws for each kind; the chest has a single sprite. */
const MAX_TIER: Readonly<Record<VariantKind, number>> = {
  chest: 1,
  heart: 3,
  shield: 4,
  'xp-boost': 3,
  'coins-boost': 3,
};

/**
 * Whether an item kind offers colour variants.
 * @param kind kit item kind
 * @returns true for chests, hearts, shields and boosts
 */
export function hasIconVariants(kind: ItemKind): kind is VariantKind {
  return kind in MAX_TIER;
}

/**
 * Ids of the colour variants of a kind, the kit's own colours first.
 * @param kind kit item kind
 * @returns variant ids, empty when the kind has none
 */
export function iconVariants(kind: ItemKind): readonly string[] {
  if (!hasIconVariants(kind)) {
    return [];
  }
  if (kind === 'chest') {
    return Object.keys(CHEST_DESIGNS);
  }
  const twin = SHADED_KINDS[kind].twin;
  return ['classic', ...Object.keys(SHARED_PALETTES).filter(id => id !== twin)];
}

/**
 * Variant a kind starts with: the one with the kit's own colours.
 * @param kind kit item kind
 * @returns the first variant id, or an empty string when the kind has none
 */
export function defaultIconVariant(kind: ItemKind): string {
  return iconVariants(kind)[0] ?? '';
}

/**
 * Layers of a kit sprite repainted with one variant's colours.
 * @param kind item kind with variants
 * @param tier strength tier, clamped to what the kind draws
 * @param variant variant id; an unknown id keeps the kit colours
 * @returns the layers to draw on a 20x20 grid
 */
export function variantLayers(
  kind: VariantKind,
  tier: number,
  variant: string,
): readonly SpriteLayer[] {
  const max = MAX_TIER[kind];
  const sprite =
    max === 1
      ? KIT_SPRITES[kind]
      : KIT_SPRITES[`${kind}${Math.min(max, Math.max(1, Math.round(tier)))}`];
  if (kind === 'chest') {
    const palette: ChestPalette | undefined = CHEST_DESIGNS[variant];
    if (!palette) {
      return sprite;
    }
    return sprite.map(layer => {
      const role: ChestRole | undefined = CHEST_ROLES[layer.fill];
      return role === undefined ? layer : { d: layer.d, fill: palette[role] };
    });
  }
  const shaded = SHADED_KINDS[kind];
  const shades: Shades | undefined = SHARED_PALETTES[variant];
  if (variant === 'classic' || !shades) {
    return sprite;
  }
  return sprite.map(layer => {
    const role: number | undefined = shaded.roles[layer.fill];
    return role === undefined ? layer : { d: layer.d, fill: shades[role] };
  });
}
