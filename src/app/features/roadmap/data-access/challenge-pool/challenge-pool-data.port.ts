import { Observable } from 'rxjs';
import { ChallengePoolItem, ChallengePoolType } from './challenge-pool.models';

/**
 * Single data gateway for the Motor challenge pool (HU-47) — same pattern as
 * {@link RoadmapDataPort}. Switching implementation is one line in `roadmap.providers.ts`:
 *   { provide: ChallengePoolDataPort, useClass: HttpChallengePoolAdapter }
 */
export abstract class ChallengePoolDataPort {
  /**
   * GET /api/roadmap/courses/{courseId}/challenge-pool?type={PRACTICAL|THEORETICAL}.
   * The backend answers an `{ data: [...], message, success, timestamp }` envelope with the
   * challenges of the requested modality.
   */
  abstract listChallengePool(
    courseCohortId: string,
    type: ChallengePoolType,
  ): Observable<ChallengePoolItem[]>;
}
