/**
 * View models for the student "Mis Cursos" redesign
 * (`screen-cursos-alumno` mock).
 *
 * These types describe exactly what the mock renders: cycle tabs, toolbar
 * state (search, pending filter, sort, grid/list view) and course cards.
 * They carry no backend shape; once the real student-courses contract
 * exists, map it onto these models in the courses data-access layer.
 */

/** Cycle tabs of the student courses screen. */
export type StudentCourseTab = 'active' | 'history' | 'all';

/** Pending filter of the toolbar. */
export type StudentCourseStatus = 'all' | 'pending';

/** Ordering of the toolbar. `recent` keeps the source order. */
export type StudentCourseSort = 'recent' | 'name' | 'progress';

/** Student course card of the grid and list views. */
export interface StudentCourse {
  /** Stable course code (e.g. `MSI`). */
  readonly code: string;
  /** Short name (e.g. `MSI`). */
  readonly name: string;
  /** Full display name (e.g. `2026 - Metodología de Sistemas II`). */
  readonly fullName: string;
  /** Professor in charge. */
  readonly teacher: string;
  /** Term tag (e.g. `4to Cuatrimestre`). */
  readonly period: string;
  /** Completion percentage in `[0, 100]`. */
  readonly completedPct: number;
  /** Game level of the student in the course. */
  readonly level: number;
  /** Available lives out of 3. */
  readonly lives: number;
  /** Pending mandatory items; `0` renders the `Al día` pill. */
  readonly pendingCount: number;
  /** In `En curso` when true, in `Historial` when false. */
  readonly active: boolean;
}

/**
 * Applies the toolbar state (tab, pending filter, sort, free-text search)
 * to a list of student courses. Pure function so it stays unit-testable
 * without a component fixture.
 */
export function filterStudentCourses(
  courses: readonly StudentCourse[],
  tab: StudentCourseTab,
  status: StudentCourseStatus,
  sort: StudentCourseSort,
  query: string,
): StudentCourse[] {
  let visible = courses.filter(course => {
    if (tab === 'active' && !course.active) return false;
    if (tab === 'history' && course.active) return false;
    if (status === 'pending' && course.pendingCount === 0) return false;
    return true;
  });

  const normalizedQuery = query.trim().toLowerCase();
  if (normalizedQuery.length > 0) {
    visible = visible.filter(
      course =>
        course.fullName.toLowerCase().includes(normalizedQuery) ||
        course.name.toLowerCase().includes(normalizedQuery) ||
        course.teacher.toLowerCase().includes(normalizedQuery),
    );
  }

  if (sort === 'name') {
    return [...visible].sort((left, right) => left.name.localeCompare(right.name));
  }
  if (sort === 'progress') {
    return [...visible].sort((left, right) => right.completedPct - left.completedPct);
  }
  return [...visible];
}
