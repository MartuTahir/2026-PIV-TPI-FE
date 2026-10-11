import { enrollmentToCourseRef } from './course-enrollment-mapper';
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

describe('enrollmentToCourseRef', () => {
  it('uses the cohort id and course name, without any accounting value', () => {
    expect(enrollmentToCourseRef(enrollment('c-1', 'msi'), 0)).toEqual({
      courseId: 'c-1',
      courseName: 'msi',
      backpack: { tone: 'red', emblemText: 'MS' },
    });
  });

  it('picks the backpack color by position', () => {
    expect(enrollmentToCourseRef(enrollment('c-6', 'Java'), 5).backpack.tone).toBe('red');
    expect(enrollmentToCourseRef(enrollment('c-2', 'Java'), 1).backpack.tone).toBe('green');
  });
});
