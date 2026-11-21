import {
  ProfessorCourseOverview,
  professorTasks,
  professorTotals,
} from './professor-overview.models';

const course = (over: Partial<ProfessorCourseOverview>): ProfessorCourseOverview => ({
  id: 'a',
  name: 'Curso A',
  active: null,
  enrolled: null,
  pendingChallenges: null,
  answersContentId: null,
  nextDueAt: null,
  appeals: null,
  requests: null,
  ...over,
});

describe('professorTasks', () => {
  it('adds no line for a course with nothing to do, or that could not be read', () => {
    expect(professorTasks([course({ pendingChallenges: 0, appeals: null })])).toEqual([]);
  });

  it('puts the closest deadline first', () => {
    const tasks = professorTasks([
      course({ id: 'late', pendingChallenges: 1, nextDueAt: '2026-12-01T00:00:00Z' }),
      course({ id: 'soon', pendingChallenges: 1, nextDueAt: '2026-11-03T00:00:00Z' }),
      course({ id: 'none', appeals: 9 }),
    ]);
    expect(tasks.map(task => task.courseId)).toEqual(['soon', 'late', 'none']);
  });

  it('links each task to its queue', () => {
    const [task] = professorTasks([course({ id: 'x', requests: 2 })]);
    expect(task.link).toEqual(['/courses', 'x', 'pending-requests']);
  });

  it('opens the answers task on the content to grade first', () => {
    const [task] = professorTasks([
      course({ id: 'x', pendingChallenges: 2, answersContentId: 'content-7' }),
    ]);
    expect(task.link).toEqual(['/courses', 'x', 'grades', 'corrections']);
    expect(task.queryParams).toEqual({ content: 'content-7' });
  });

  it('keeps the plain link when the course has no content to open', () => {
    const [task] = professorTasks([course({ id: 'x', pendingChallenges: 2 })]);
    expect(task.link).toEqual(['/courses', 'x', 'grades', 'corrections']);
    expect(task.queryParams).toBeNull();
  });

  it('adds no query to the appeals and requests tasks', () => {
    const tasks = professorTasks([
      course({ id: 'x', appeals: 1, requests: 1, answersContentId: 'content-7' }),
    ]);
    expect(tasks.map(task => task.queryParams)).toEqual([null, null]);
  });
});

describe('professorTotals', () => {
  it('sums every course and keeps the closest deadline of the pending challenges', () => {
    const totals = professorTotals([
      course({ id: 'a', pendingChallenges: 2, nextDueAt: '2026-11-09T00:00:00Z', appeals: 0 }),
      course({ id: 'b', pendingChallenges: 1, nextDueAt: '2026-11-05T00:00:00Z', appeals: 1 }),
      course({ id: 'c', pendingChallenges: 0, nextDueAt: '2026-11-04T00:00:00Z' }),
    ]);
    expect(totals.challenges).toBe(3);
    expect(totals.firstDue).toBe('2026-11-05T00:00:00Z');
    expect(totals.appeals).toBe(1);
  });

  it('leaves out what no course could read and counts activity only where it is known', () => {
    const totals = professorTotals([
      course({ id: 'a', active: 6, enrolled: 8 }),
      course({ id: 'b', active: null, enrolled: 30 }),
      course({ id: 'c', active: 0, enrolled: 0 }),
    ]);
    expect(totals.requests).toBeNull();
    expect(totals.active).toBe(6);
    expect(totals.enrolled).toBe(8);
  });
});
