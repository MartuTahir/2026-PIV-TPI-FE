import { Observable } from 'rxjs';
import { RankingOrder, RankingView } from './ranking.models';

/** Why the ranking could not be read; the page has one message per cause (T-45.7). */
export type RankingFailure = 'forbidden' | 'notFound' | 'unavailable' | 'network' | 'unknown';

/**
 * Error every {@link RankingDataPort} raises when the ranking cannot be read, so the page tells
 * the cause apart without knowing the transport.
 */
export class RankingLoadError extends Error {
  constructor(
    readonly kind: RankingFailure,
    options?: ErrorOptions,
  ) {
    super(`The ranking could not be read: ${kind}`, options);
    this.name = 'RankingLoadError';
  }
}

/**
 * Single data gateway for the ranking — same pattern as {@link RoadmapDataPort}
 * (01-arquitectura-y-stack.md §4). No component builds the per-role view: it asks for it here
 * and the adapter (Phases 0-2) or the BFF (Phase 3) returns it already filtered by the token.
 *
 * Switching implementation is one line in `ranking.providers.ts`:
 *   { provide: RankingDataPort, useClass: HttpRankingAdapter }  // or InMemoryRankingAdapter
 */
export abstract class RankingDataPort {
  /**
   * Cohort standings table. The SHAPE of the result depends on the session role
   * (06-contrato-api.md §3): `StudentRankingView` for ALUMNO (top 3, bottom 3,
   * their row and anonymous cutoffs) or `StaffRankingView` for PROFESOR (all identified).
   * Fails with a {@link RankingLoadError}.
   */
  abstract getRanking(courseCohortId: string, groupId?: string | null): Observable<RankingView>;

  /**
   * Current lives of one identified student (the own row, or any row for staff). The ranking
   * endpoint does not bring lives, so the detail asks for them when it opens. Null when the
   * source has no value.
   */
  abstract getCurrentLives(courseCohortId: string, studentId: string): Observable<number | null>;

  /**
   * Most lives a student can have in the course (PAR-12), as Backoffice sets it for that course.
   * Read from the student's account; `isOwn` picks the student's own account or, for staff, the
   * student's. Null when the source has no value: the detail then shows the lives alone.
   */
  abstract getMaxLives(
    courseCohortId: string,
    studentId: string,
    isOwn: boolean,
  ): Observable<number | null>;

  /**
   * Updates the ordering criterion (XP vs SCORE) of the roadmap (T-45.11).
   */
  abstract updateRankingOrder(roadmapId: string, order: RankingOrder): Observable<void>;
}
