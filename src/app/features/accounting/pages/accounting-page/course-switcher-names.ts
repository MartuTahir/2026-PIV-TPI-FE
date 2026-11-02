import { I18nPort } from '../../../../core/i18n';
import type { SwitchableCourse } from '../../../../shared/ui/course-switcher/course-switcher.component';
import { CourseRef } from '../../data-access/accounting.models';

/** Reads a `yyyy-MM-dd` date as a local calendar day, so no time zone moves it a day back. */
function calendarDay(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * The courses of the switcher, named after their cohort (or their subject, for a cohort without
 * a name of its own). Two cohorts can still read alike (two unnamed cohorts of one subject), so
 * those get their dates too ("Gestión de Desarrollo de Software · 13/10 – 11/12"), with the year
 * when the cohorts of that name do not all start the same year; a name used once, or a course
 * without dates, stays as it is.
 * @param i18n translation port, read in the active language and locale
 * @param courses the student's courses, in Course order
 * @returns one entry per course, in the same order
 */
export function courseSwitcherNames(
  i18n: I18nPort,
  courses: readonly Pick<CourseRef, 'courseId' | 'courseName' | 'startDate' | 'endDate'>[],
): SwitchableCourse[] {
  const uses = new Map<string, number>();
  const startYears = new Map<string, Set<string>>();
  for (const { courseName, startDate } of courses) {
    uses.set(courseName, (uses.get(courseName) ?? 0) + 1);
    if (startDate) {
      startYears.set(
        courseName,
        (startYears.get(courseName) ?? new Set()).add(startDate.slice(0, 4)),
      );
    }
  }
  const dayMonth = new Intl.DateTimeFormat(i18n.locale(), { day: 'numeric', month: 'numeric' });
  const withYear = new Intl.DateTimeFormat(i18n.locale(), {
    day: 'numeric',
    month: 'numeric',
    year: '2-digit',
  });
  return courses.map(({ courseId, courseName, startDate, endDate }) => {
    if ((uses.get(courseName) ?? 0) < 2 || !startDate || !endDate) {
      return { id: courseId, name: courseName };
    }
    const date = (startYears.get(courseName)?.size ?? 0) > 1 ? withYear : dayMonth;
    return {
      id: courseId,
      name: i18n.t('accounting.page.courseWithDates', {
        name: courseName,
        from: date.format(calendarDay(startDate)),
        to: date.format(calendarDay(endDate)),
      }),
    };
  });
}
