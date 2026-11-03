import { ProfessorCourseOverview, professorTasks } from './professor-overview.models';

const course = (over: Partial<ProfessorCourseOverview>): ProfessorCourseOverview => ({
  id: 'a',
  name: 'Curso A',
  approvalRate: null,
  progress: null,
  active: null,
  enrolled: null,
  attendance: null,
  highRisk: null,
  pendingAnswers: null,
  nextDueAt: null,
  appeals: null,
  requests: null,
  ...over,
});

describe('professorTasks', () => {
  it('adds no line for a course with nothing to do, or that could not be read', () => {
    expect(professorTasks([course({ pendingAnswers: 0, appeals: null })])).toEqual([]);
  });

  it('puts the closest deadline first', () => {
    const tasks = professorTasks([
      course({ id: 'late', pendingAnswers: 1, nextDueAt: '2026-12-01T00:00:00Z' }),
      course({ id: 'soon', pendingAnswers: 1, nextDueAt: '2026-11-03T00:00:00Z' }),
      course({ id: 'none', appeals: 9 }),
    ]);
    expect(tasks.map(task => task.courseId)).toEqual(['soon', 'late', 'none']);
  });

  it('links each task to its queue', () => {
    const [task] = professorTasks([course({ id: 'x', requests: 2 })]);
    expect(task.link).toEqual(['/courses', 'x', 'pending-requests']);
  });
});
