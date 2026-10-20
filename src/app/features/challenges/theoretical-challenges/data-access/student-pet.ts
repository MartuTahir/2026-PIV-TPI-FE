import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, defer, map, of } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { ApiResponse } from '../../../../core/models';

/**
 * The pets a student can have, the closed list of roadmap (Tema 10): the ids of
 * `GET /api/roadmap/.../students/me/pet`. The catalog belongs to roadmap: it
 * must match theirs. `DEMON` is the flying demon and `DEMON_WALK` the one that
 * walks; `OVNI` is the flying saucer and `ALIEN` the biped. Roadmap stores the id of its
 * 3D catalog (`ovni`, `demon_walk`...) and sends it in capitals.
 */
export const PET_KINDS = [
  'DRONE',
  'CHICKEN',
  'ROBOT',
  'ROBOT_V2',
  'PENGUIN',
  'FOX',
  'BAT',
  'GHOST',
  'DEMON',
  'DEMON_WALK',
  'ALIEN',
  'OVNI',
  'OWL',
  'ALPAKING',
  'DRAGON',
  'CACTORO',
  'NINJA',
  'SNOWMAN',
  'YETI',
  'ZOMBIE',
] as const;

export type PetKind = (typeof PET_KINDS)[number];

/** The only two variants roadmap admits, and only for the chicken and the robot. */
export type PetColor = 'A' | 'B';

/** The pets that have a variant to choose; the rest never carry a color. */
const PETS_WITH_COLOR: readonly PetKind[] = ['CHICKEN', 'ROBOT'];

/** The student's pet: which one and, when it has variants, its color. */
export interface StudentPet {
  kind: PetKind;
  color?: PetColor;
}

/** The pet of a student who has not chosen one, as roadmap defaults it. */
export const DEFAULT_PET: StudentPet = { kind: 'DRONE' };

/**
 * The `data` of `GET /api/roadmap/courses/{courseId}/students/me/pet` and of the global one: Roadmap
 * wraps every successful response in `{ data, message, success, timestamp }`.
 */
export interface StudentPetResponse {
  pet: string | null;
  color: string | null;
}

/**
 * API path of the student's pet in a course, behind the gateway's `/api/roadmap/**`.
 * @param courseId the course the world endpoint answered with
 * @returns the endpoint
 */
export const coursePetEndpoint = (courseId: string): string =>
  `/roadmap/courses/${courseId}/students/me/pet`;

/** API path of the student's most recently saved pet, for when the course is unknown. */
export const GLOBAL_PET_ENDPOINT = '/roadmap/students/me/pet';

/**
 * Reads what roadmap sent as a pet the front can draw.
 * @param response the body of the pet endpoint
 * @returns the pet; the default one when there is none or its id is unknown
 */
export const petFromResponse = (response: StudentPetResponse | null): StudentPet => {
  // `UFO` is how the saucer was first called; it is the same pet as roadmap's `OVNI`.
  const sent = response?.pet === 'UFO' ? 'OVNI' : response?.pet;
  const kind = PET_KINDS.find(candidate => candidate === sent);
  if (!kind) return DEFAULT_PET;
  if (!PETS_WITH_COLOR.includes(kind)) return { kind };
  // A pet with variants and no (or an unknown) color shows variant A.
  return { kind, color: response?.color === 'B' ? 'B' : 'A' };
};

/**
 * The student's pet, which plays the student in the arcade modes (HU74). It
 * belongs to roadmap, which answers with the student of the session. Whatever
 * goes wrong (no answer, an unknown id) the student plays with the default pet:
 * it is decoration and must never block the attempt.
 */
@Injectable({ providedIn: 'root' })
export class StudentPetService {
  private readonly http = inject(HttpGenericService);
  private readonly current = signal<StudentPet | null>(DEFAULT_PET);

  /** The pet to draw, or null to use the scene's own character. */
  readonly pet = this.current.asReadonly();

  /**
   * Asks roadmap for the pet of the student. Cold: unsubscribing cancels it.
   * @param courseId the course of the challenge; without it, the most recent pet the student saved
   * @returns completes once the pet is set
   */
  load(courseId: string | null): Observable<void> {
    return defer(() => {
      this.current.set(DEFAULT_PET);
      const endpoint = courseId ? coursePetEndpoint(courseId) : GLOBAL_PET_ENDPOINT;
      return this.http.get<ApiResponse<StudentPetResponse>>(endpoint).pipe(
        catchError(() => of(null)),
        map(response => {
          this.current.set(petFromResponse(response?.data ?? null));
        }),
      );
    });
  }

  /**
   * Switches the pet on or off, only for the test attempts.
   * @param pet the pet to show, or null for the scene's character
   */
  use(pet: StudentPet | null): void {
    this.current.set(pet);
  }
}
