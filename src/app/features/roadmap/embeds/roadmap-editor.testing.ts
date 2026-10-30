import { type Provider, signal } from '@angular/core';
import { of } from 'rxjs';

import { ChallengesService } from '../../challenges/data-access/challenges.service';
import { emptyChallengePoolCatalog } from '../data-access/challenge-pool/challenge-pool.models';
import { ChallengePoolStore } from '../data-access/challenge-pool/challenge-pool.store';
import { BASE_DIFFICULTY_OPTIONS } from '../data-access/course-parameters/course-parameters.models';
import { CourseParametersStore } from '../data-access/course-parameters/course-parameters.store';
import { InMemoryRoadmapAdapter } from '../data-access/roadmap/in-memory-roadmap.adapter';
import { RoadmapDataPort } from '../data-access/roadmap/roadmap-data.port';
import { RoadmapSelection } from '../data-access/roadmap/roadmap-selection';
import { RoadmapStore } from '../data-access/roadmap/roadmap.store';

/**
 * `provideRoadmapEditor()` for specs: the in-memory roadmap (seed course included) instead of
 * `tpi-roadmap`, and an empty Motor pool and history, so a page that embeds the roadmap editor
 * renders without HTTP.
 */
export function provideRoadmapEditorTesting(): Provider[] {
  return [
    { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
    RoadmapSelection,
    RoadmapStore,
    {
      provide: ChallengePoolStore,
      useValue: {
        catalog: signal(emptyChallengePoolCatalog()),
        reload: (): void => undefined,
        enable: (): void => undefined,
      },
    },
    {
      provide: CourseParametersStore,
      useValue: {
        difficultyOptions: signal(BASE_DIFFICULTY_OPTIONS),
        maxRetries: signal(5),
        examTimeLimitMinutes: signal(60),
        xpOf: (key: string): number | null =>
          BASE_DIFFICULTY_OPTIONS.find(option => option.key === key)?.xp ?? null,
      },
    },
    {
      provide: ChallengesService,
      useValue: {
        getChallenge: () =>
          of({ id: 'c', status: 'PUBLISHED', currentVersion: 1, type: 'THEORETICAL' }),
        getChallengeVersions: () => of([]),
        getOwnChallenges: () => of({ content: [] }),
      },
    },
  ];
}
