import { Injectable, signal } from '@angular/core';

/**
 * The worlds of roadmap (Tema 10), each with its own pets. The catalog belongs
 * to roadmap: these values are ours until the contract is agreed, and must
 * match theirs then.
 */
export type RoadmapWorld =
  | 'MEADOW'
  | 'LAVA'
  | 'SNOW'
  | 'WILD_WEST'
  | 'PIRATE_ISLAND'
  | 'SPACE'
  | 'CEMETERY'
  | 'JAPAN'
  | 'ZOMBIE_APOCALYPSE'
  | 'CYBERPUNK'
  | 'PYRAMIDS'
  | 'MEDIEVAL'
  | 'PLATFORM';

/** What the prototype shows until roadmap tells the world of a challenge. */
export const DEFAULT_WORLD: RoadmapWorld = 'MEADOW';

/**
 * The world of the challenge being solved, which gives the arcade modes their
 * scene (HU74, spike): the professor no longer picks it. It belongs to
 * roadmap: the front will ask them through the gateway once the contract is
 * agreed. Until then it is the default world, and the test attempts set theirs.
 */
@Injectable({ providedIn: 'root' })
export class ChallengeWorldService {
  private readonly current = signal<RoadmapWorld>(DEFAULT_WORLD);

  /** The world whose scene to draw. */
  readonly world = this.current.asReadonly();

  /**
   * Sets the world, only for the test attempts.
   * @param world the world of the test attempt
   */
  use(world: RoadmapWorld): void {
    this.current.set(world);
  }
}
