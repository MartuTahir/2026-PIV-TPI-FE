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
  it('uses the cohort id, course name and dates, without any accounting value', () => {
    expect(enrollmentToCourseRef(enrollment('c-1', 'msi'))).toEqual({
      courseId: 'c-1',
      courseName: 'msi',
      backpack: { emblemText: 'MS' },
      startDate: '2026-03-01',
      endDate: '2026-07-31',
    });
  });
});
