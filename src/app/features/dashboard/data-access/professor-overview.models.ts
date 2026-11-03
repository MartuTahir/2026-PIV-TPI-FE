/** What the professor home shows of one course. `null` means the value could not be read. */
export interface ProfessorCourseOverview {
  readonly id: string;
  readonly name: string;
  /** Percent from 0 to 100. */
  readonly approvalRate: number | null;
  /** Mean progress of the students, percent from 0 to 100. */
  readonly progress: number | null;
  readonly active: number | null;
  readonly enrolled: number | null;
  /** Mean attendance, percent from 0 to 100. */
  readonly attendance: number | null;
  readonly highRisk: number | null;
  readonly pendingAnswers: number | null;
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
          ? course.pendingAnswers
          : kind === 'appeals'
            ? course.appeals
            : course.requests;
      if (!count) return [];
      return [
        {
          kind,
          count,
          courseId: course.id,
          courseName: course.name,
          dueAt: kind === 'answers' ? course.nextDueAt : null,
          link: ['/courses', course.id, ...TASK_PATHS[kind]],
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
