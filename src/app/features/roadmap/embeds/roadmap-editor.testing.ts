import { type Provider, signal } from '@angular/core';
import { of, throwError } from 'rxjs';

import { ChallengesService } from '../../challenges/data-access/challenges.service';
import { emptyChallengePoolCatalog } from '../data-access/challenge-pool/challenge-pool.models';
import { ChallengePoolStore } from '../data-access/challenge-pool/challenge-pool.store';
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
      useValue: { catalog: signal(emptyChallengePoolCatalog()), reload: (): void => undefined },
    },
    {
      provide: ChallengesService,
      useValue: {
        getChallengeVersions: () => of([]),
        getChallengeSummary: () => throwError(() => new Error('no summary in the testing editor')),
        getOwnChallenges: () => of({ content: [] }),
      },
    },
  ];
}
