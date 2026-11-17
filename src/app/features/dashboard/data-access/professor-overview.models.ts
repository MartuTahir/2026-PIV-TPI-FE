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
  readonly requests: number | null;
}

export type ProfessorTaskKind = 'answers' | 'appeals' | 'requests';

/** One line of "Para atender". */
export interface ProfessorTask {
  readonly kind: ProfessorTaskKind;
  readonly courseId: string;
  readonly courseName: string;
  readonly count: number;
  readonly dueAt: string | null;
  readonly link: readonly string[];
  /** Query of the link: the content the queue opens on. `null` when the link needs none. */
  readonly queryParams: { readonly content: string } | null;
}

const TASK_PATHS: Record<ProfessorTaskKind, readonly string[]> = {
  answers: ['grades', 'corrections'],
  appeals: ['grades', 'appeals'],
  requests: ['pending-requests'],
};

const TASK_ORDER: readonly ProfessorTaskKind[] = ['answers', 'appeals', 'requests'];

/**
 * Turns the courses into the to-do list: deadlines first, the closest one on top, then the rest in
 * the order of {@link TASK_ORDER} and by size. Courses with nothing to do add no line.
 *
 * @param courses overview of each course
 * @returns the tasks, most urgent first
 */
export function professorTasks(courses: readonly ProfessorCourseOverview[]): ProfessorTask[] {
  const tasks = courses.flatMap(course =>
    TASK_ORDER.flatMap((kind): ProfessorTask[] => {
      const count =
        kind === 'answers'
          ? course.pendingChallenges
          : kind === 'appeals'
            ? course.appeals
            : course.requests;
      if (!count) return [];
      const content = kind === 'answers' ? course.answersContentId : null;
      return [
        {
          kind,
          count,
          courseId: course.id,
          courseName: course.name,
          dueAt: kind === 'answers' ? course.nextDueAt : null,
          link: ['/courses', course.id, ...TASK_PATHS[kind]],
          queryParams: content ? { content } : null,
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
    requests: sum(courses.map(course => course.requests)),
    active: reporting.length > 0 ? sum(reporting.map(course => course.active)) : null,
    enrolled: reporting.length > 0 ? sum(reporting.map(course => course.enrolled)) : null,
  };
}
