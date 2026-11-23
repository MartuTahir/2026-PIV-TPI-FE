import { ProfessorCourseOverview, professorTotals } from './professor-overview.models';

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
