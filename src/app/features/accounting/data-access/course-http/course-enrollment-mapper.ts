import { BackpackTone, CourseRef } from '../accounting.models';
import { BackendCourseEnrollment } from './course-enrollments-api.service';

/** Backpack colors, assigned to courses in order. */
const BACKPACK_TONES: readonly BackpackTone[] = ['red', 'green', 'cyan', 'gold', 'magenta'];

/**
 * One enrolled course: `courseId` is the cohort id and the name comes from Course. It
 * carries no balance, lives or XP: those are read from Accounting and Roadmap and never
 * assumed. The backpack is derived from the course, since no service defines it.
 *
 * @param index position of the course, used to pick the backpack color.
 */
export function enrollmentToCourseRef(
  enrollment: BackendCourseEnrollment,
  index: number,
): CourseRef {
  return {
    courseId: enrollment.cohortId,
    courseName: enrollment.courseBaseName,
    backpack: {
      tone: BACKPACK_TONES[index % BACKPACK_TONES.length],
      emblemText: enrollment.courseBaseName.slice(0, 2).toUpperCase(),
    },
  };
}
