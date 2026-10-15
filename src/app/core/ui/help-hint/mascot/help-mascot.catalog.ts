import type { PetType } from './help-mascot.pose';

/** What it takes to draw one pet: where its model is, how it moves and how big it is. */
export interface PetSpec {
  readonly type: PetType;
  /** URL of the model, relative to the app. */
  readonly url: string;
  /**
   * Size the model is fitted to, in scene units. The standard is about 1.1; tall or fragile
   * models (a ghost that stretches, a wide drone) get a bit less so they never leave the stage.
   */
  readonly size: number;
}

/** Where the Harbor world keeps its pets (PR #571 of the front repo, not merged yet). */
const PETS_BASE = 'assets/harbor/mascotas';

const glb = (file: string, type: PetType, size = 1.1): PetSpec => ({
  type,
  url: `${PETS_BASE}/${file}`,
  size,
});

/**
 * Pets that have a model, by the value of the avatar's `pet` field.
 *
 * This mirrors `PET_GLB` of the Harbor world (PR #573 of the front repo: 18 models, flying or
 * ground, plus the chicken). It is a copy on purpose while that PR is not merged: once it is,
 * replace this table by its catalog so there is a single source of truth.
 *
 * Not drawn yet: `owl`, which Roadmap builds in code (`createFlyingOwl`) and does not expose.
 * A pet without an entry here is shown as "no mascot", never as an error.
 */
const PETS: Readonly<Record<string, PetSpec>> = {
  ovni: glb('Ovni.glb', 'fly'),
  drone: glb('Drone.glb', 'fly'),
  ghost: glb('Ghost.glb', 'fly', 1.0),
  demon: glb('Demon.glb', 'fly'),
  bat: glb('Bat.glb', 'fly'),
  alpaking: glb('Alpaking.glb', 'fly'),
  dragon: glb('Dragon.glb', 'fly', 1.15),
  fox: glb('Fox.glb', 'ground'),
  robot: glb('Robot.glb', 'ground'),
  alien: glb('AlienPet2.glb', 'ground'),
  cactoro: glb('Cactoro.glb', 'ground'),
  demon_walk: glb('DemonWalk.glb', 'ground'),
  ninja: glb('Ninja.glb', 'ground'),
  penguin: glb('penguin.glb', 'ground', 1.05),
  robot_v2: glb('RobotV2.glb', 'ground'),
  snowman: glb('snowman.glb', 'ground', 1.05),
  yeti: glb('Yeti.glb', 'ground'),
  zombie: glb('ZombiePet.glb', 'ground'),
  chicken: {
    type: 'ground',
    url: 'assets/harbor/cosmetics/mixed/chicken_plushie_A.gltf',
    size: 1.08,
  },
};

/**
 * The spec of a pet.
 * @param kind value of the avatar's `pet` field
 * @returns what is needed to draw it, or `null` when it has no model (nothing is drawn)
 */
export function petSpec(kind: string): PetSpec | null {
  return PETS[kind] ?? null;
}

/** Pets that can be drawn, for tests and tooling. */
export function drawablePets(): string[] {
  return Object.keys(PETS);
}
