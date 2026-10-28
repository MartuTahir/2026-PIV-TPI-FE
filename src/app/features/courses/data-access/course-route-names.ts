import type { RouteName } from '../../../core/routing/named-url-serializer';

import type { MyCohortSummary } from './course-cohort.models';
import { cohortDisplayName } from './cohort-settings.models';

/** Fixed paths of the courses module must never be shadowed by a subject with the same name. */
export const COURSE_FIXED_PATHS: ReadonlySet<string> = new Set([
  'access-denied',
  'import',
  'surveys',
]);

/** Normalizes a subject name into one readable, URL-safe path segment. */
export function courseNameSlug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Stable short discriminator shared by every member of the same cohort. */
function discriminator(id: string): string {
  let hash = 2166136261;
  for (const character of id) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(36);
}

/**
 * A subject name plus a short cohort key. Neither the key nor its presence depends on which
 * other courses the person can access, so shared links cannot select another commission.
 */
export function courseRouteNames(cohorts: readonly MyCohortSummary[]): RouteName[] {
  const unique = [...new Map(cohorts.map(cohort => [cohort.id, cohort])).values()];
  return unique.map(cohort => {
    const base = courseNameSlug(cohort.courseBaseName || cohortDisplayName(cohort)) || 'course';
    const key = discriminator(cohort.id);
    return { id: cohort.id, name: `${base}-${key}`, key };
  });
}
