import {
  type AvatarModularConfig,
  sanitizeModularConfig,
} from '../../../harbor/data-access/avatar-config';
import type { Biome } from '../world-gen/world-types';

/**
 * The course's guide character (HU-69, T-69.2): Hernán by default, the same teacher in every biome.
 * The teacher only picks the name, the hair (short, long or bald) and its color, and the beard
 * (with or without) and its color. The robe and the open book never change; each biome adds an
 * accessory of its own (a mate in the meadow, a cutlass and a parrot on the pirate island...).
 */

/** Hair the teacher can pick. */
export const MENTOR_HAIR_STYLES = ['short', 'long', 'bald'] as const;
export type MentorHair = (typeof MENTOR_HAIR_STYLES)[number];

/** Modular avatar piece of each hair: the knight's everyday cut, the mage's long hair, none. */
const HAIR_PIECE: Record<MentorHair, string> = { short: 'knight', long: 'mage', bald: 'none' };

/* ui-review: domain 3D avatar mesh tint colors (in-game character data, not UI theme tokens) */
/** Colors offered for hair and beard: grey shades first, then natural colors. */
export const MENTOR_COLORS = [
  { hex: '#f5f5f4', name: 'mentorEditor.color.white' },
  { hex: '#d4d4d8', name: 'mentorEditor.color.lightGrey' },
  { hex: '#a1a1aa', name: 'mentorEditor.color.grey' },
  { hex: '#71717a', name: 'mentorEditor.color.darkGrey' },
  { hex: '#1e1726', name: 'mentorEditor.color.black' },
  { hex: '#6b4226', name: 'mentorEditor.color.brown' },
  { hex: '#e6c27a', name: 'mentorEditor.color.blond' },
  { hex: '#c2502a', name: 'mentorEditor.color.red' },
] as const;

/** What the teacher can change of the guide's look. */
export interface MentorLook {
  hair: MentorHair;
  hairColor: string;
  beard: boolean;
  beardColor: string;
}

/** Hernán as he is by default: short light-grey hair and a short light-grey beard. */
export const DEFAULT_MENTOR_LOOK: MentorLook = {
  hair: 'short',
  hairColor: '#d4d4d8',
  beard: true,
  beardColor: '#d4d4d8',
};

/** Longest name the teacher can give the guide (same limit as the backend). */
export const MENTOR_NAME_MAX_LENGTH = 40;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const colorOr = (value: unknown, fallback: string): string =>
  typeof value === 'string' && HEX_COLOR.test(value) ? value.toLowerCase() : fallback;

/**
 * Reads a saved look. Any value that is not allowed goes back to Hernán's, so an old or
 * hand-edited value can never break the guide. Any valid color is accepted.
 * @param raw look as the backend returned it, or null when the course did not change it
 * @returns the look, or null when the course keeps the default
 */
export function sanitizeMentorLook(raw: unknown): MentorLook | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const look = raw as Partial<Record<keyof MentorLook, unknown>>;
  return {
    hair: MENTOR_HAIR_STYLES.includes(look.hair as MentorHair)
      ? (look.hair as MentorHair)
      : DEFAULT_MENTOR_LOOK.hair,
    hairColor: colorOr(look.hairColor, DEFAULT_MENTOR_LOOK.hairColor),
    beard: typeof look.beard === 'boolean' ? look.beard : DEFAULT_MENTOR_LOOK.beard,
    beardColor: colorOr(look.beardColor, DEFAULT_MENTOR_LOOK.beardColor),
  };
}

/** Props of a biome that are not avatar pieces: the 3D engine loads their models. */
export type MentorProp = 'cutlass' | 'parrot';

/** What each biome adds to the guide: an avatar piece and/or props the engine attaches. */
export interface BiomeAccessory {
  /** Avatar pieces (right hand or head: the left hand holds the book). */
  config: Partial<AvatarModularConfig>;
  props: MentorProp[];
}

const ACCESSORIES: Record<Biome, BiomeAccessory> = {
  meadow: { config: { rightHandItem: 'mate_argentino' }, props: [] },
  desert: { config: { rightHandItem: 'staff.gltf' }, props: [] },
  snow: { config: { headItem: 'bear_hat' }, props: [] },
  lava: { config: { headItem: 'helmet' }, props: [] },
  space: { config: { headItem: 'star_orbit' }, props: [] },
  japan: { config: { rightHandItem: 'mug_full.gltf' }, props: [] },
  zombie: { config: { headItem: 'skel_mage_hat' }, props: [] },
  cemetery: { config: { headItem: 'skel_mage_hat' }, props: [] },
  cyberpunk: { config: { headItem: 'gamer_glasses' }, props: [] },
  pirate: { config: {}, props: ['cutlass', 'parrot'] },
};

/**
 * The accessory a biome gives the guide (the teacher does not pick it).
 * @param biome world biome
 * @returns avatar pieces and props
 */
export function biomeAccessory(biome: Biome): BiomeAccessory {
  return ACCESSORIES[biome] ?? { config: {}, props: [] };
}

/**
 * Turns the guide's look into the modular avatar the 3D engine builds (same pieces as the
 * student's avatar): always the mage's robe, plus the biome's accessory. The book is added apart.
 * @param look guide's look
 * @param biome world biome, for its accessory; none outside a world (the editor preview)
 * @returns the full avatar configuration
 */
export function mentorAvatarConfig(look: MentorLook, biome?: Biome): AvatarModularConfig {
  return sanitizeModularConfig({
    characterClass: 'Mage',
    headStyle: 'Mage',
    topStyle: 'Mage',
    pantsStyle: 'Mage',
    shoesStyle: 'Mage',
    hairStyle: HAIR_PIECE[look.hair],
    hairColor: look.hairColor,
    beardStyle: look.beard ? 'short' : 'none',
    beardColor: look.beardColor,
    showCape: false,
    backItem: 'none',
    headItem: 'none',
    pet: 'none',
    rightHandItem: 'none',
    leftHandItem: 'none',
    ...(biome ? biomeAccessory(biome).config : {}),
  });
}

/**
 * Cleans the name the teacher typed: trimmed, and blank means "keep Hernán".
 * @param name typed or saved name
 * @returns the name to show, or null for the default
 */
export function cleanMentorName(name: string | null | undefined): string | null {
  const clean = name?.trim() ?? '';
  return clean === '' ? null : clean.slice(0, MENTOR_NAME_MAX_LENGTH);
}
