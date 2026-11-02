import { ParamMap, Router, UrlTree } from '@angular/router';

import { roadmapReturnTarget } from './roadmap-return-context';

/**
 * Where an attempt goes back to in the roadmap, from what its entry point left in the query. A
 * theoretical attempt is not only opened from the world: "Continuar" in the attempts lists resumes
 * it too, and the student needs the same way back from there.
 *
 * In order: the unit the roadmap opened it from, the world the attempts list keeps as `returnUrl`
 * (a tree, so its `?roadmap=` survives) and, knowing only the course, the worlds of that course.
 *
 * @param router parses and validates `returnUrl`, which arrives from the address bar
 * @param currentUrl URL of the attempt, whose organization `returnUrl` has to match
 * @param query query params of the attempt
 * @returns router commands or a tree for the way back, or `null` when the origin is unknown or the
 *   `returnUrl` is not a world of the current organization
 */
export function attemptRoadmapLink(
  router: Router,
  currentUrl: string,
  query: ParamMap,
): readonly string[] | UrlTree | null {
  const courseId = query.get('courseId');
  const sectionId = query.get('sectionId');
  if (courseId && sectionId) return ['/roadmap/play', courseId, sectionId];
  const target = roadmapReturnTarget(router, currentUrl, query.get('returnUrl'));
  if (target) return target.tree;
  return courseId ? ['/roadmap/play', courseId] : null;
}
