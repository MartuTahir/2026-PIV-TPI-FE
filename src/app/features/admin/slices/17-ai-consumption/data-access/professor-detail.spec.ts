import {
  COURSE_UUID,
  MOCK_PROFESSOR,
  MOCK_STUDENT,
  PROFESSOR_UUID,
} from './ai-consumption-users.fixture';
import { UserConsumption } from './ai-consumption.models';
import { professorDetailOf } from './professor-detail';

const OTHER_COURSE = 'c0ffee00-0000-4000-8000-000000000002';

const SECOND_COURSE_ROW: UserConsumption = {
  ...MOCK_PROFESSOR,
  courseCohortId: OTHER_COURSE,
  consumedUsd: '2.0000',
  calls: 1,
  tokens: 250,
};

describe('professorDetailOf', () => {
  it('adds the courses of the professor exactly and tells the share of each one', () => {
    // GIVEN: two courses of the professor and a row of somebody else
    const rows = [MOCK_PROFESSOR, MOCK_STUDENT, SECOND_COURSE_ROW];

    // WHEN
    const detail = professorDetailOf(rows, PROFESSOR_UUID);

    // THEN
    expect(detail).toEqual({
      userId: PROFESSOR_UUID,
      consumedUsd: '10.0000',
      calls: 5,
      tokens: 1_250,
      courses: [
        {
          courseCohortId: COURSE_UUID,
          consumedUsd: '8.0000',
          calls: 4,
          tokens: 1_000,
          sharePct: 80,
        },
        {
          courseCohortId: OTHER_COURSE,
          consumedUsd: '2.0000',
          calls: 1,
          tokens: 250,
          sharePct: 20,
        },
      ],
    });
  });

  it('returns null when no row belongs to the professor', () => {
    // GIVEN / WHEN / THEN
    expect(professorDetailOf([MOCK_STUDENT], PROFESSOR_UUID)).toBeNull();
  });

  it('leaves the share unknown when the professor spent nothing', () => {
    // GIVEN
    const idle = { ...MOCK_PROFESSOR, consumedUsd: '0.0000' };

    // WHEN
    const detail = professorDetailOf([idle], PROFESSOR_UUID);

    // THEN
    expect(detail?.consumedUsd).toBe('0.0000');
    expect(detail?.courses[0].sharePct).toBeNull();
  });

  it('does not report a total it could not add', () => {
    // GIVEN: an amount the service sent broken
    const broken = { ...SECOND_COURSE_ROW, consumedUsd: 'n/a' };

    // WHEN
    const detail = professorDetailOf([MOCK_PROFESSOR, broken], PROFESSOR_UUID);

    // THEN
    expect(detail?.consumedUsd).toBeNull();
    expect(detail?.courses.every(course => course.sharePct === null)).toBe(true);
  });
});
