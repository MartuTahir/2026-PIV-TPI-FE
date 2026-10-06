/**
 * View models for the student home (dashboard) redesign.
 *
 * These types describe exactly what the `screen-dashboard-alumno` mock
 * renders: recently accessed courses and the deadline timeline. They carry
 * no backend shape; once the real dashboard contract exists, map it onto
 * these models in the dashboard data-access layer.
 */

/** Deadline filter of the student timeline (mock `timeline-filter-select`). */
export type TimelineFilter = 'all' | 'overdue' | 'upcoming';

/** Ordering of the student timeline (mock `timeline-sort-select`). */
export type TimelineSort = 'date' | 'course';

/** Deadline state of a timeline activity. */
export type TimelineStatus = 'overdue' | 'urgent' | 'open';

/** Course card of the "recently accessed" carousel. */
export interface RecentCourseCard {
  /** Stable course code (e.g. `MSI`). */
  readonly code: string;
  /** Full display name (e.g. `2026 - Metodología de Sistemas II`). */
  readonly fullName: string;
  /** Professor in charge. */
  readonly teacher: string;
  /** Term tag (e.g. `4to Cuatrimestre`). */
  readonly period: string;
  /** Completion percentage in `[0, 100]`. */
  readonly completedPct: number;
  /** Pending mandatory items; `0` renders the `Al día` pill. */
  readonly pendingCount: number;
}

/** Deadline entry of the student timeline. */
export interface TimelineActivity {
  readonly id: string;
  /** Human-readable date (e.g. `jueves, 24 de septiembre de 2026`). */
  readonly dateLabel: string;
  readonly title: string;
  readonly courseName: string;
  readonly status: TimelineStatus;
  /** Student-facing status chip (e.g. `Atrasados`, `Próximo a vencer`). */
  readonly statusLabel: string;
  /** Activity kind (e.g. `Vencimiento de Tarea`, `Cuestionario Práctico`). */
  readonly kind: string;
  /** Game-flavoured reward line (e.g. `+15 Monedas TPI · +40 XP`). */
  readonly reward: string;
  /** Call to action (e.g. `Resolver Misión`). */
  readonly actionLabel: string;
}

/**
 * Applies the timeline toolbar state (filter, sort, free-text search) to a
 * list of activities. Pure function so it stays unit-testable without a
 * component fixture. `date` keeps the source order (already chronological).
 */
export function filterTimelineActivities(
  activities: readonly TimelineActivity[],
  filter: TimelineFilter,
  sort: TimelineSort,
  query: string,
): TimelineActivity[] {
  const normalizedQuery = query.trim().toLowerCase();
  const visible = activities.filter(activity => {
    if (filter === 'overdue' && activity.status !== 'overdue') return false;
    if (filter === 'upcoming' && activity.status === 'overdue') return false;
    if (normalizedQuery.length === 0) return true;
    return (
      activity.title.toLowerCase().includes(normalizedQuery) ||
      activity.courseName.toLowerCase().includes(normalizedQuery) ||
      activity.kind.toLowerCase().includes(normalizedQuery)
    );
  });
  if (sort === 'course') {
    return [...visible].sort((left, right) => left.courseName.localeCompare(right.courseName));
  }
  return [...visible];
}
