import { enrollmentToCourseAccounting } from './course-enrollment-mapper';
import { BackendCourseEnrollment } from './course-enrollments-api.service';

const enrollment = (cohortId: string, courseBaseName: string): BackendCourseEnrollment => ({
  enrollmentId: `e-${cohortId}`,
  cohortId,
  courseBaseName,
  courseBaseDescription: null,
  cohortStatus: 'ACTIVE',
  startDate: '2026-03-01',
  endDate: '2026-07-31',
  enrollmentStatus: 'VALIDATED',
  enrolledDatetime: '2026-09-27T21:49:41.804Z',
});

describe('enrollmentToCourseAccounting', () => {
  it('uses the cohort id and course name, with empty accounting', () => {
    const course = enrollmentToCourseAccounting(enrollment('c-1', 'msi'), 0);

    expect(course.courseId).toBe('c-1');
    expect(course.courseName).toBe('msi');
    expect(course.coins).toBe(0);
    expect(course.unlockedItems).toEqual([]);
    expect(course.challengeTypes).toEqual(['practical', 'theoretical', 'llm']);
    expect(course.equippedItems.map(g => g.slots)).toEqual([
      [null, null, null],
      [null, null, null],
      [null, null, null],
    ]);
  });

  it('derives the backpack from the course name and its position', () => {
    expect(enrollmentToCourseAccounting(enrollment('c-1', 'msi'), 0).backpack).toEqual({
      tone: 'red',
      emblemText: 'MS',
    });
    expect(enrollmentToCourseAccounting(enrollment('c-6', 'Java'), 5).backpack.tone).toBe('red');
    expect(enrollmentToCourseAccounting(enrollment('c-2', 'Java'), 1).backpack.tone).toBe('green');
  });
});
