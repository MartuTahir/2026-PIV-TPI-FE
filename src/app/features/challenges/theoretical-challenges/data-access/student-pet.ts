import { Injectable, signal } from '@angular/core';

/**
 * The pets a student can have, as roadmap (Tema 10) offers them today, one or
 * more per world (their sheet of 05/10). The catalog belongs to roadmap: the
 * values here must match theirs once the contract is agreed. The owl and the
 * drone came from their first list and are no longer in it.
 */
export type PetKind =
  | 'CHICKEN'
  | 'FOX'
  | 'DEMON'
  | 'FLYING_DEMON'
  | 'PENGUIN'
  | 'SNOWMAN'
  | 'YETI'
  | 'CACTUS_MAN'
  | 'ALIEN'
  | 'FLYING_ALIEN'
  | 'BAT'
  | 'GHOST'
  | 'NINJA'
  | 'ZOMBIE'
  | 'MUMMY'
  | 'CAT'
  | 'DRAGON'
  | 'OWL'
  | 'DRONE';

/** Every pet, in the order the test attempts go through them. */
export const PET_KINDS: readonly PetKind[] = [
  'CHICKEN',
  'FOX',
  'DEMON',
  'FLYING_DEMON',
  'PENGUIN',
  'SNOWMAN',
  'YETI',
  'CACTUS_MAN',
  'ALIEN',
  'FLYING_ALIEN',
  'BAT',
  'GHOST',
  'NINJA',
  'ZOMBIE',
  'MUMMY',
  'CAT',
  'DRAGON',
  'OWL',
  'DRONE',
];

/** The student's pet: which one and, when it has variants, its color. */
export interface StudentPet {
  kind: PetKind;
  color?: string;
}

/** What the prototype shows until roadmap tells which pet the student has. */
export const DEFAULT_PET: StudentPet = { kind: 'CHICKEN', color: 'WHITE' };

/**
 * The student's pet, which plays the student in the arcade modes (HU74,
 * spike). It belongs to roadmap: the front will ask them through the gateway,
 * with the student's session, once the contract is agreed. Until then it is
 * the default pet, and the test attempts can switch it off to compare.
 */
@Injectable({ providedIn: 'root' })
export class StudentPetService {
  private readonly current = signal<StudentPet | null>(DEFAULT_PET);

  /** The pet to draw, or null to use the scene's own character. */
  readonly pet = this.current.asReadonly();

  /**
   * Switches the pet on or off, only for the test attempts.
   * @param pet the pet to show, or null for the scene's character
   */
  use(pet: StudentPet | null): void {
    this.current.set(pet);
  }
}
