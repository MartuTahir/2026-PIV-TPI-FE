import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CourseRef } from '../accounting.models';
import { BackendMyCohort } from './course-cohorts-api.service';
import { BackendCourseEnrollment } from './course-enrollments-api.service';

/** Enrollment status that makes the student a member of the cohort (tpi-course `EnrollmentStatus`). */
const VALIDATED_ENROLLMENT = 'VALIDATED';

/**
 * Whether the economy offers a cohort: only an ACTIVE one. The course list of a student also
 * shows the ARCHIVED ones (`courses/pages/course-list-page`), but Accounting closes the account
 * when a course is archived and `accounts/me` answers 409 `ACCOUNTING_ACCOUNT_INACTIVE`, so the
 * economy of an archived course would only show that error.
 * @param cohort the cohort as Course sends it
 */
export function isOfferedCohort(cohort: BackendMyCohort): boolean {
  return cohort.status === 'ACTIVE';
}

/**
 * One course of the student: `courseId` is the cohort id and the name the one the course list
 * shows, read with the same `cohortDisplayName`. It carries no balance, lives or XP: those are read from Accounting and Roadmap and
 * never assumed. The backpack emblem is derived from the course name, since no service defines
 * it; its color is the accent the user picked, so the course does not set it.
 * @param cohort the cohort as Course sends it
 */
export function cohortToCourseRef(cohort: BackendMyCohort): CourseRef {
  const courseName = cohortDisplayName(cohort);
  return {
    courseId: cohort.id,
    courseName,
    backpack: {
      emblemText: courseName.slice(0, 2).toUpperCase(),
    },
    startDate: cohort.startDate,
    endDate: cohort.endDate,
  };
}

/**
 * Cohorts whose enrollment is not validated yet. Course lists a cohort to its student from the
 * moment they ask to join (`PENDING`), but the services that check the membership (Accounting,
 * Roadmap, Market, the attendance of Course) answer 403 until a professor validates it.
 *
 * A cohort with no enrollment in the list is not pending: only a status Course did send keeps a
 * cohort out, so a missing or failed enrollments read never hides a validated course.
 * @param enrollments enrollments of the student as Course sends them
 */
export function pendingCohortIds(enrollments: readonly BackendCourseEnrollment[]): Set<string> {
  const validated = new Set<string>();
  const pending = new Set<string>();
  for (const enrollment of enrollments) {
    const isValidated = (enrollment.enrollmentStatus ?? '').toUpperCase() === VALIDATED_ENROLLMENT;
    (isValidated ? validated : pending).add(enrollment.cohortId);
  }
  // A validated enrollment wins over an older pending one of the same cohort.
  for (const cohortId of validated) pending.delete(cohortId);
  return pending;
}

/**
 * The courses the economy offers, in Course order.
 * @param cohorts cohorts as Course sends them
 */
export function offeredCourses(cohorts: readonly BackendMyCohort[]): CourseRef[] {
  return cohorts.filter(isOfferedCohort).map(cohortToCourseRef);
}
