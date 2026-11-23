import type { CourseCohortItem } from '../../courses/data-access/course-cohort.models';

/** What the professor home shows of one course. `null` means the value could not be read. */
export interface ProfessorCourseOverview {
  readonly id: string;
  readonly name: string;
  /** Students active in the last seven days. */
  readonly active: number | null;
  readonly enrolled: number | null;
  /** Challenges with at least one answer waiting for the professor. */
  readonly pendingChallenges: number | null;
  /** The content whose answers the professor grades first; the queue of answers opens on it. */
  readonly answersContentId: string | null;
  /** Closest deadline of the pending answers (ISO-8601 UTC). */
  readonly nextDueAt: string | null;
  readonly appeals: number | null;
  /** Challenges with integrity alerts (theoretical signals or practical similarity). */
  readonly alerts: number | null;
  readonly requests: number | null;
}

export type ProfessorTaskKind = 'answers' | 'appeals' | 'alerts' | 'requests';

/** One line of "Para atender". */
export interface ProfessorTask {
  readonly kind: ProfessorTaskKind;
  readonly courseId: string;
  readonly courseName: string;
  readonly count: number;
  readonly dueAt: string | null;
  readonly link: readonly string[];
  /** Query of the link (the content the queue opens on, the filter of Entregas), or `null`. */
  readonly queryParams: Readonly<Record<string, string>> | null;
}

/** The queue of each task inside the course; the alerts have none (see {@link taskLink}). */
const TASK_PATHS: Record<Exclude<ProfessorTaskKind, 'alerts'>, readonly string[]> = {
  answers: ['grades', 'corrections'],
  appeals: ['grades', 'appeals'],
  requests: ['pending-requests'],
};

const TASK_ORDER: readonly ProfessorTaskKind[] = ['answers', 'appeals', 'alerts', 'requests'];

/** What the account can open, which changes where a task leads. */
export interface ProfessorTaskAccess {
  /** Entregas of a course, which asks for the capability to author challenges. */
  readonly submissions: boolean;
}

/**
 * Where a task leads. With Entregas, the answers open it (its challenges with pending corrections
 * come first) and the appeals open it narrowed to the challenges with appeals, as its "Ver desafíos
 * con apelaciones" button does. Without it, the queues of the course.
 */
function taskLink(
  kind: ProfessorTaskKind,
  course: ProfessorCourseOverview,
  access: ProfessorTaskAccess,
): Pick<ProfessorTask, 'link' | 'queryParams'> {
  if (kind === 'answers' && access.submissions) {
    return { link: ['/courses', course.id, 'submissions'], queryParams: null };
  }
  if (kind === 'appeals' && access.submissions) {
    return { link: ['/courses', course.id, 'submissions'], queryParams: { show: 'appeals' } };
  }
  if (kind === 'alerts') {
    // Without Entregas, the integrity review of the course is the one place that lists them.
    return access.submissions
      ? { link: ['/courses', course.id, 'submissions'], queryParams: { show: 'integrity' } }
      : { link: ['/challenges/theoretical/integrity'], queryParams: { cohortId: course.id } };
  }
  const content = kind === 'answers' ? course.answersContentId : null;
  return {
    link: ['/courses', course.id, ...TASK_PATHS[kind]],
    queryParams: content ? { content } : null,
  };
}

/**
 * Turns the courses into the to-do list: deadlines first, the closest one on top, then the rest in
 * the order of {@link TASK_ORDER} and by size. Courses with nothing to do add no line.
 *
 * @param courses overview of each course
 * @param access what the account can open, which decides where the answers and appeals lead
 * @returns the tasks, most urgent first
 */
export function professorTasks(
  courses: readonly ProfessorCourseOverview[],
  access: ProfessorTaskAccess = { submissions: false },
): ProfessorTask[] {
  const tasks = courses.flatMap(course =>
    TASK_ORDER.flatMap((kind): ProfessorTask[] => {
      const count = {
        answers: course.pendingChallenges,
        appeals: course.appeals,
        alerts: course.alerts,
        requests: course.requests,
      }[kind];
      if (!count) return [];
      return [
        {
          kind,
          count,
          courseId: course.id,
          courseName: course.name,
          dueAt: kind === 'answers' ? course.nextDueAt : null,
          ...taskLink(kind, course, access),
        },
      ];
    }),
  );
  return tasks.sort(
    (a, b) =>
      (a.dueAt ?? '9').localeCompare(b.dueAt ?? '9') ||
      TASK_ORDER.indexOf(a.kind) - TASK_ORDER.indexOf(b.kind) ||
      b.count - a.count,
  );
}

/** What the home sums over every course it read. `null` means no course could tell. */
export interface ProfessorTotals {
  readonly challenges: number | null;
  /** Closest deadline of the pending challenges (ISO-8601 UTC). */
  readonly firstDue: string | null;
  readonly appeals: number | null;
  readonly alerts: number | null;
  readonly requests: number | null;
  /** Students active in the last seven days, over the courses that report both numbers. */
  readonly active: number | null;
  readonly enrolled: number | null;
}

function sum(values: readonly (number | null)[]): number | null {
  const known = values.filter((value): value is number => value !== null);
  return known.length > 0 ? known.reduce((total, value) => total + value, 0) : null;
}

/**
 * Totals of every course for the summary on top of the home. A value no course could read stays
 * `null`, so the home leaves it out instead of showing a false 0.
 *
 * @param courses the courses the home read
 * @returns the totals
 */
export function professorTotals(courses: readonly ProfessorCourseOverview[]): ProfessorTotals {
  const reporting = courses.filter(course => course.active !== null && !!course.enrolled);
  const dues = courses
    .filter(course => !!course.pendingChallenges)
    .map(course => course.nextDueAt)
    .filter((due): due is string => !!due)
    .sort();
  return {
    challenges: sum(courses.map(course => course.pendingChallenges)),
    firstDue: dues[0] ?? null,
    appeals: sum(courses.map(course => course.appeals)),
    alerts: sum(courses.map(course => course.alerts)),
    requests: sum(courses.map(course => course.requests)),
    active: reporting.length > 0 ? sum(reporting.map(course => course.active)) : null,
    enrolled: reporting.length > 0 ? sum(reporting.map(course => course.enrolled)) : null,
  };
}

/** The day of an ISO date or date-time (`2026-11-14`), comparable as text. */
const dayOf = (iso: string): string => iso.slice(0, 10);

/**
 * The courses the home reads first: the ones being taught today, which hold the answers and the
 * appeals, then the ones still to start, then the finished ones; each group keeps the order it
 * came in. The list arrives newest first, so courses of the next term would fill the few the home
 * reads and leave out the running ones.
 *
 * @param cohorts the courses of the professor, in the order the list sends them
 * @param today the current day (`YYYY-MM-DD`)
 * @returns the same courses, the running ones first
 */
export function runningCoursesFirst(
  cohorts: readonly CourseCohortItem[],
  today: string,
): CourseCohortItem[] {
  const rank = (cohort: CourseCohortItem): number => {
    if (dayOf(cohort.startDate) > today) return 1;
    return dayOf(cohort.endDate) < today ? 2 : 0;
  };
  return cohorts
    .map((cohort, index) => ({ cohort, index, rank: rank(cohort) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(entry => entry.cohort);
}
