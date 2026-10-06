import { Observable } from 'rxjs';
import { BadgeCatalog, GrantedBadge, NewBadge } from './badges.models';

/**
 * Single data gateway for the badge catalog — same pattern as {@link RoadmapDataPort}.
 * The catalog is per course-cohort (HU-20, T-20.2: `/courses/{courseId}/badges`), not global.
 *
 * Switching implementation is one line in `roadmap.providers.ts`:
 *   { provide: BadgesDataPort, useClass: HttpBadgesAdapter }
 */
export abstract class BadgesDataPort {
  /** GET /api/roadmap/courses/{courseId}/badges — SYSTEM + TEACHER badges */
  abstract getCatalog(courseCohortId: string): Observable<BadgeCatalog[]>;
  /** GET /api/roadmap/courses/{courseId}/students/{studentId}/badges (delegated to seed until T-22.2). */
  abstract getEarnedByStudent(studentId: string): Observable<GrantedBadge[]>;
  /** POST /api/roadmap/courses/{courseId}/badges — PROFESOR / ADMIN only. */
  abstract create(courseCohortId: string, dto: NewBadge): Observable<BadgeCatalog>;
}
