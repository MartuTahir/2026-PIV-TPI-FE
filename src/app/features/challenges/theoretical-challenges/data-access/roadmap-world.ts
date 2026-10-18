import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, defer, map, of } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { ApiResponse } from '../../../../core/models';

/**
 * The biomes of roadmap (Tema 10), the closed list its `SectionEntity.biome`
 * has and the `world` of `GET /api/roadmap/challenges/{id}/world` carries. The
 * catalog belongs to roadmap: it must match theirs.
 */
export const ROADMAP_WORLDS = [
  'MEADOW',
  'DESERT',
  'SNOW',
  'LAVA',
  'SPACE',
  'ZOMBIE',
  'CYBERPUNK',
  'CEMETERY',
  'JAPAN',
  'PIRATE_ISLAND',
] as const;

export type RoadmapWorld = (typeof ROADMAP_WORLDS)[number];

/** What the arcade shows when roadmap has no world for the challenge (404) or cannot answer. */
export const DEFAULT_WORLD: RoadmapWorld = 'MEADOW';

/**
 * Whether a value roadmap sent is one of the worlds the front has art for.
 * @param value the `world` of the response
 * @returns true when it is a known world
 */
export const isRoadmapWorld = (value: unknown): value is RoadmapWorld =>
  typeof value === 'string' && (ROADMAP_WORLDS as readonly string[]).includes(value);

/**
 * The `data` of `GET /api/roadmap/challenges/{challengeId}/world`: Roadmap wraps every successful
 * response in `{ data, message, success, timestamp }`, and the interceptor converts the case.
 */
export interface ChallengeWorldResponse {
  challengeId: string;
  sectionId: string;
  courseId: string;
  world: string;
}

/** API path of the world of a challenge, behind the gateway's `/api/roadmap/**`. */
export const challengeWorldEndpoint = (challengeId: string): string =>
  `/roadmap/challenges/${challengeId}/world`;

/**
 * The world of the challenge being solved, which gives the arcade modes their
 * scene (HU74): the professor does not pick it. It belongs to roadmap, which
 * answers with the biome of the section that holds the challenge's node. Until
 * it answers, and whenever it cannot (no node, an unknown biome, a network
 * error), it is the default world: the scene is decoration and must never
 * block the attempt. The test attempts set theirs.
 */
@Injectable({ providedIn: 'root' })
export class ChallengeWorldService {
  private readonly http = inject(HttpGenericService);
  private readonly current = signal<RoadmapWorld>(DEFAULT_WORLD);

  /** The world whose scene to draw. */
  readonly world = this.current.asReadonly();

  /**
   * Asks roadmap for the world of the challenge and draws it. Cold: the caller
   * cancels it by unsubscribing, so a slow answer never paints over the attempt
   * that replaced it.
   * @param challengeId the challenge of the attempt; none keeps the default world
   * @returns the course roadmap placed the challenge in, to ask for the student's pet
   *     there, or null when there is none
   */
  resolve(challengeId: string | null | undefined): Observable<string | null> {
    return defer(() => {
      this.current.set(DEFAULT_WORLD);
      if (!challengeId) return of(null);
      return this.http
        .get<ApiResponse<ChallengeWorldResponse>>(challengeWorldEndpoint(challengeId))
        .pipe(
          map(({ data: response }) => {
            if (!isRoadmapWorld(response.world)) return null;
            this.current.set(response.world);
            return response.courseId ?? null;
          }),
          catchError(() => of(null)),
        );
    });
  }

  /**
   * Sets the world, only for the test attempts.
   * @param world the world of the test attempt
   */
  use(world: RoadmapWorld): void {
    this.current.set(world);
  }
}
