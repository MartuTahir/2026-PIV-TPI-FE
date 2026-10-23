import { CourseRef } from '../accounting.models';
import { BackendCourseEnrollment } from './course-enrollments-api.service';

/**
 * One enrolled course: `courseId` is the cohort id and the name comes from Course. It
 * carries no balance, lives or XP: those are read from Accounting and Roadmap and never
 * assumed. The backpack emblem is derived from the course name, since no service defines it;
 * its color is the accent the user picked, so the course does not set it.
 */
export function enrollmentToCourseRef(enrollment: BackendCourseEnrollment): CourseRef {
  return {
    courseId: enrollment.cohortId,
    courseName: enrollment.courseBaseName,
    backpack: {
      emblemText: enrollment.courseBaseName.slice(0, 2).toUpperCase(),
    },
    startDate: enrollment.startDate,
    endDate: enrollment.endDate,
  };
}
