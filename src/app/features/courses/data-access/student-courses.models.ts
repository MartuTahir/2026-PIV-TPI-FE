import { CourseStats } from '../../../core/ui/course-card/course-card.component';
import { MyCohortSummary } from './course-cohort.models';

/**
 * View models for the student "Mis Cursos" redesign
 * (`screen-cursos-alumno` mock).
 *
 * Built from `GET /course/course-cohorts/me` (`MyCohortSummary`). The mock's
 * gamified extras (progress, level, lives, pending challenges) have no backend
 * contract yet, so they are not modelled: the cards simply leave them out.
 */

/** Cycle tabs of the student courses screen. */
export type StudentCourseTab = 'active' | 'history' | 'all';

/** Ordering of the toolbar. `recent` keeps the source order. */
export type StudentCourseSort = 'recent' | 'name';

/** Student course card of the grid and list views. */
export interface StudentCourse {
  /** Course cohort id; the `:id` of `/roadmap/play/:id`. */
  readonly id: string;
  /** Display name of the course (the base course name). */
  readonly name: string;
  /** Cohort period as a readable date range. */
  readonly period: string;
  /** In `En curso` when true, in `Historial` when false. */
  readonly active: boolean;
  /** XP, coins and lives of the student in the course; absent while unknown. */
  readonly stats?: CourseStats | null;
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('es-AR');
}

/** Maps a cohort of the authenticated student onto the card model. */
export function toStudentCourse(
  cohort: MyCohortSummary,
  stats: CourseStats | null = null,
): StudentCourse {
  return {
    id: cohort.id,
    name: cohort.courseBaseName,
    period: `${formatDate(cohort.startDate)} – ${formatDate(cohort.endDate)}`,
    active: cohort.status === 'ACTIVE',
    stats: stats ?? undefined,
  };
}

/**
 * Applies the toolbar state (tab, sort, free-text search) to a list of
 * student courses. Pure function so it stays unit-testable without a
 * component fixture.
 */
export function filterStudentCourses(
  courses: readonly StudentCourse[],
  tab: StudentCourseTab,
  sort: StudentCourseSort,
  query: string,
): StudentCourse[] {
  let visible = courses.filter(course => {
    if (tab === 'active' && !course.active) return false;
    if (tab === 'history' && course.active) return false;
    return true;
  });

  const normalizedQuery = query.trim().toLowerCase();
  if (normalizedQuery.length > 0) {
    visible = visible.filter(course => course.name.toLowerCase().includes(normalizedQuery));
  }

  if (sort === 'name') {
    return [...visible].sort((left, right) => left.name.localeCompare(right.name));
  }
  return [...visible];
}
