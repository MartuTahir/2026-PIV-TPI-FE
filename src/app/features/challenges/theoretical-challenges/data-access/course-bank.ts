import { Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, map } from 'rxjs';

/**
 * HU111: the bank lives inside a course. Its pages are mounted under
 * `/courses/:cohortId/question-bank`, so the course comes from a parent route.
 */
export const COHORT_PARAM = 'cohortId';

/** Path of the bank tab inside the course layout. */
export const COURSE_BANK_PATH = 'question-bank';

/** The bank outside a course: it lists every question of the professor and creates none. */
const STANDALONE_BANK = ['/challenges/theoretical/bank'];

/**
 * The course of the current route, read from any ancestor. It follows the
 * route, because moving to another course reuses the same page component.
 * Must be called in an injection context.
 * @returns the course id, or undefined outside a course
 */
export const routeCohortId = (): Signal<string | undefined> => {
  const route = inject(ActivatedRoute);
  return toSignal(
    combineLatest(route.pathFromRoot.map(step => step.paramMap)).pipe(
      map(maps => maps.map(params => params.get(COHORT_PARAM)).find(Boolean) ?? undefined),
    ),
    { initialValue: undefined },
  );
};

/**
 * Where the bank is: the course tab, or the standalone bank outside a course.
 * @param cohortId the course, if any
 * @returns the router commands of the bank
 */
export const bankUrl = (cohortId: string | undefined): string[] =>
  cohortId ? ['/courses', cohortId, COURSE_BANK_PATH] : STANDALONE_BANK;

/**
 * Where a new question is created. Only inside a course: the backend creates no
 * question of the bank without one.
 * @param cohortId the course
 * @returns the router commands of the editor in creation mode
 */
export const newQuestionUrl = (cohortId: string): string[] => [
  ...bankUrl(cohortId),
  'questions',
  'new',
];

/**
 * Where a question of the bank is edited, keeping the professor in the course.
 * @param itemId the question
 * @param cohortId the course, if any
 * @returns the router commands of the editor in edit mode
 */
export const editQuestionUrl = (itemId: number | string, cohortId: string | undefined): string[] =>
  cohortId
    ? [...bankUrl(cohortId), 'questions', String(itemId), 'edit']
    : ['/challenges/theoretical/questions', String(itemId), 'edit'];
