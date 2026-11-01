import { describe, expect, it } from 'vitest';

import { englishI18n, spanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseRef } from '../../data-access/accounting.models';
import { courseSwitcherNames } from './course-switcher-names';

function course(
  courseId: string,
  courseName: string,
  startDate?: string,
  endDate?: string,
): CourseRef {
  return { courseId, courseName, backpack: { emblemText: 'XX' }, startDate, endDate };
}

const GESTION = 'Gestión de Desarrollo de Software';

describe('courseSwitcherNames', () => {
  it('adds the dates to the cohorts of a subject the student takes twice', () => {
    const names = courseSwitcherNames(spanishI18n(), [
      course('a', GESTION, '2026-10-14', '2026-11-14'),
      course('b', 'Programacion IV', '2026-10-13', '2026-12-30'),
      course('c', GESTION, '2026-10-13', '2026-12-11'),
    ]);

    expect(names).toEqual([
      { id: 'a', name: `${GESTION} · 14/10 – 14/11` },
      { id: 'b', name: 'Programacion IV' },
      { id: 'c', name: `${GESTION} · 13/10 – 11/12` },
    ]);
  });

  it('keeps every name as it is when none repeats', () => {
    const names = courseSwitcherNames(spanishI18n(), [
      course('a', GESTION, '2026-10-14', '2026-11-14'),
      course('b', 'Programacion IV', '2026-10-13', '2026-12-30'),
    ]);

    expect(names.map(course => course.name)).toEqual([GESTION, 'Programacion IV']);
  });

  it('writes the dates in the active language', () => {
    const [first] = courseSwitcherNames(englishI18n(), [
      course('a', GESTION, '2026-10-14', '2026-11-14'),
      course('c', GESTION, '2026-10-13', '2026-12-11'),
    ]);

    expect(first.name).toBe(`${GESTION} · 10/14 – 11/14`);

    const [older] = courseSwitcherNames(englishI18n(), [
      course('a', GESTION, '2025-10-13', '2025-12-11'),
      course('c', GESTION, '2026-10-13', '2026-12-11'),
    ]);
    expect(older.name).toBe(`${GESTION} · 10/13/25 – 12/11/25`);
  });

  it('keeps the name of a repeated course that brings no dates', () => {
    const names = courseSwitcherNames(spanishI18n(), [
      course('a', GESTION),
      course('c', GESTION, '2026-10-13', '2026-12-11'),
    ]);

    expect(names.map(entry => entry.name)).toEqual([GESTION, `${GESTION} · 13/10 – 11/12`]);
  });

  it('reads each date as its calendar day, whatever the time zone', () => {
    const [first] = courseSwitcherNames(spanishI18n(), [
      course('a', GESTION, '2026-01-01', '2026-03-31'),
      course('c', GESTION, '2026-04-01', '2026-06-30'),
    ]);

    expect(first.name).toBe(`${GESTION} · 1/1 – 31/3`);
  });

  it('adds no dates to two cohorts of one subject that have names of their own', () => {
    const names = courseSwitcherNames(spanishI18n(), [
      course('865d70ba', 'Programacion 5', '2026-10-26', '2027-02-26'),
      course('42348ac6', 'Arquitectura de sistemas operativos', '2026-10-18', '2027-01-10'),
    ]);

    expect(names).toEqual([
      { id: '865d70ba', name: 'Programacion 5' },
      { id: '42348ac6', name: 'Arquitectura de sistemas operativos' },
    ]);
  });

  it('adds no dates to two cohorts of one subject with the same dates and names of their own', () => {
    const names = courseSwitcherNames(spanishI18n(), [
      course('b453bf09', 'ACC 1', '2026-10-31', '2027-02-28'),
      course('67fdba2e', 'ACC 2', '2026-10-31', '2027-02-28'),
    ]);

    expect(names).toEqual([
      { id: 'b453bf09', name: 'ACC 1' },
      { id: '67fdba2e', name: 'ACC 2' },
    ]);
  });

  it('adds the dates to two cohorts given the same name', () => {
    const names = courseSwitcherNames(spanishI18n(), [
      course('a', 'Programacion 5', '2026-10-26', '2027-02-26'),
      course('b', 'Programacion 5', '2026-10-18', '2027-01-10'),
    ]);

    expect(names.map(entry => entry.name)).toEqual([
      'Programacion 5 · 26/10 – 26/2',
      'Programacion 5 · 18/10 – 10/1',
    ]);
  });

  it('adds the year when the cohorts of the subject start in different years', () => {
    const names = courseSwitcherNames(spanishI18n(), [
      course('a', GESTION, '2025-10-13', '2025-12-11'),
      course('c', GESTION, '2026-10-13', '2026-12-11'),
    ]);

    expect(names.map(entry => entry.name)).toEqual([
      `${GESTION} · 13/10/25 – 11/12/25`,
      `${GESTION} · 13/10/26 – 11/12/26`,
    ]);
  });
});
