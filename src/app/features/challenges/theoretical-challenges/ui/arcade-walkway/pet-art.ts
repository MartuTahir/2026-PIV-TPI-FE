import { PetKind, StudentPet } from '../../data-access/student-pet';
import { SpriteSheet } from './arcade-scenes';

/** Where the pets' sprites live (see the arcade CREDITS.md). */
const ART = 'assets/theoretical-challenges/arcade/pets';

/**
 * A pet as the arcade modes draw it: the same animations as a scene's player.
 * Each scene sets its size (`SceneArt.petSize`), so its pixels match the scene's.
 */
export interface PetArt {
  label: string;
  idle: SpriteSheet;
  walk: SpriteSheet;
  /**
   * Empty rows of the 48 px frame under the feet: the sprite goes down this many
   * frame pixels so a walking pet stands on the floor. A flying pet keeps 0 and floats.
   */
  ground: number;
}

/** Most pets leave one pet pixel (2 frame pixels) empty under the feet. */
const GROUND = 2;

/** A pet whose sheets follow the `<file>-idle.png` / `<file>-walk.png` naming, 4 frames each. */
const sheets = (label: string, file: string, ground = GROUND): PetArt => ({
  label,
  idle: { image: `${ART}/${file}-idle.png`, frames: 4 },
  walk: { image: `${ART}/${file}-walk.png`, frames: 4 },
  ground,
});

/**
 * A 2D pixel art equivalent of each of roadmap's 3D pets, all in the 16 px
 * style of the chicken. A pet roadmap adds later falls back to the scene's
 * character until it is drawn.
 */
export const PET_ART: Readonly<Partial<Record<PetKind, PetArt>>> = {
  CHICKEN: sheets('Gallina', 'chicken', 1),
  FOX: sheets('Zorro', 'fox'),
  DEMON: sheets('Demonio', 'demon'),
  FLYING_DEMON: sheets('Demonio volador', 'flying_demon', 0),
  PENGUIN: sheets('Pingüino', 'penguin'),
  SNOWMAN: sheets('Hombre de nieve', 'snowman'),
  YETI: sheets('Yeti', 'yeti'),
  CACTUS_MAN: sheets('Hombre cactus', 'cactus_man'),
  ALIEN: sheets('Alien', 'alien'),
  FLYING_ALIEN: sheets('Alien volador', 'flying_alien', 0),
  BAT: sheets('Murciélago', 'bat', 0),
  GHOST: sheets('Fantasma', 'ghost', 0),
  NINJA: sheets('Ninja', 'ninja'),
  ZOMBIE: sheets('Zombie', 'zombie'),
  MUMMY: sheets('Momia', 'mummy'),
  CAT: sheets('Gato', 'cat'),
  DRAGON: sheets('Dragón', 'dragon'),
  OWL: sheets('Búho', 'owl'),
  DRONE: sheets('Dron', 'drone', 0),
};

/**
 * The art of the student's pet, if it is drawn.
 * @param pet the student's pet, or null
 * @returns its sprites, or null to use the scene's character
 */
export const petArt = (pet: StudentPet | null | undefined): PetArt | null =>
  (pet && PET_ART[pet.kind]) ?? null;
