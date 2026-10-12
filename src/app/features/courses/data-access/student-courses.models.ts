import { readCohortSettings } from './cohort-settings.models';
import { CurrentUserIdentity, extractTutorsList } from './cohort-tutors.util';
import { CohortStatus, MyCohortSummary } from './course-cohort.models';

/**
 * View models for the student "Mis Cursos" redesign
 * (`screen-cursos-alumno` mock).
 */

/** Cycle tabs of the student courses screen. */
export type StudentCourseTab = 'active' | 'history' | 'all';

/** Ordering of the toolbar. `recent` keeps the source order. */
export type StudentCourseSort = 'recent' | 'name';

/** Gamification metrics of the student inside the course. */
export interface StudentCourseStats {
  readonly lives: number;
  readonly maxLives: number;
  readonly coins: number;
  readonly level?: number;
  readonly currentXp?: number;
  readonly levelXp?: number;
}

/** Teaching staff member assigned to the cohort. */
export interface StudentProfessor {
  readonly id?: string;
  readonly name: string;
  readonly email?: string;
  readonly role?: string;
  readonly isCurrentUser?: boolean;
}

/** Visible section summary for the course card. */
export interface StudentSectionPreview {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly activitiesCount?: number;
}

/** Student course card of the grid and list views. */
export interface StudentCourse {
  /** Course cohort id; the `:id` of `/roadmap/play/:id`. */
  readonly id: string;
  /** Display name of the course (the base course name or cohort override). */
  readonly name: string;
  /** Long or short description of the course. */
  readonly description?: string;
  /** Cohort period as a readable date range. */
  readonly period: string;
  /** In `En curso` when true, in `Historial` when false. */
  readonly active: boolean;
  /** Underlying lifecycle status. */
  readonly status: CohortStatus;
  /** Modality identifier (e.g. VIRTUAL, PRESENTIAL, HYBRID). */
  readonly modality?: string;
  /** Hex color or theme accent for the course card. */
  readonly color?: string;
  /** Configured tags of the cohort. */
  readonly tags?: readonly string[];
  /** Gamification stats (lives, XP, coins, level). */
  readonly stats?: StudentCourseStats;
  /** Teaching staff / professors. */
  readonly professors?: readonly StudentProfessor[];
  /** Visible sections and modules of the course. */
  readonly sections?: readonly StudentSectionPreview[];
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('es-AR');
}

/** Source accounting contract for mapping stats. Level/XP are optional as CourseBalance only guarantees coins and lives. */
export interface CourseStatsSource {
  readonly lives: number;
  readonly maxLives: number;
  readonly coins: number;
  readonly level?: number;
  readonly currentXp?: number;
  readonly levelXp?: number;
}

/** Maps a cohort of the authenticated student onto the card model. */
export function toStudentCourse(
  cohort: MyCohortSummary,
  accounting?: CourseStatsSource | null,
  professors?: readonly StudentProfessor[],
  sections?: readonly StudentSectionPreview[],
  currentUser?: CurrentUserIdentity | null,
): StudentCourse {
  const parsedSettings = readCohortSettings(cohort.settings);
  const description =
    parsedSettings.description.length > 0 ? parsedSettings.description : undefined;
  const color = parsedSettings.color.length > 0 ? parsedSettings.color : undefined;
  const modality = parsedSettings.modality.length > 0 ? parsedSettings.modality : undefined;
  const displayName = parsedSettings.displayName || cohort.courseBaseName;
  const tags = parsedSettings.tags.length > 0 ? parsedSettings.tags : undefined;

  const stats: StudentCourseStats | undefined = accounting
    ? {
        lives: accounting.lives,
        maxLives: accounting.maxLives,
        coins: accounting.coins,
        ...(accounting.level !== undefined ? { level: accounting.level } : {}),
        ...(accounting.currentXp !== undefined ? { currentXp: accounting.currentXp } : {}),
        ...(accounting.levelXp !== undefined ? { levelXp: accounting.levelXp } : {}),
      }
    : undefined;

  const mappedProfessors: readonly StudentProfessor[] | undefined =
    professors ??
    (cohort.settings?.['professors']
      ? extractTutorsList(cohort.settings, currentUser).map(t => ({
          ...(t.id !== undefined ? { id: t.id } : {}),
          name: t.name,
          ...(t.email !== undefined ? { email: t.email } : {}),
          ...(t.role !== undefined ? { role: t.role } : {}),
          ...(t.isCurrentUser ? { isCurrentUser: true } : {}),
        }))
      : undefined);

  const mappedSections: readonly StudentSectionPreview[] | undefined =
    sections ??
    (Array.isArray(cohort.settings?.['sections'])
      ? (cohort.settings['sections'] as readonly StudentSectionPreview[])
      : undefined);

  return {
    id: cohort.id,
    name: displayName,
    description,
    period: `${formatDate(cohort.startDate)} – ${formatDate(cohort.endDate)}`,
    active: cohort.status === 'ACTIVE',
    status: cohort.status,
    color,
    modality,
    tags,
    stats,
    professors: mappedProfessors,
    sections: mappedSections,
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
