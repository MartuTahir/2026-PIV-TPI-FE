import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import students from '../testing/credits/professor-students.json';
import history from '../testing/credits/professor-history.json';
import reservations from '../testing/credits/professor-reservations.json';
import { CourseAiCreditCursorStore } from './course-ai-credit-cursor.store';
import type { CourseCreditQuery, CourseCreditHistoryQuery } from './course-ai-credit.models';

const QUERY: CourseCreditQuery = {
  subjectId: 'teacher-1',
  cohortId: students.course_cohort_id,
  granularity: 'day',
};
const HISTORY: CourseCreditHistoryQuery = {
  subjectId: QUERY.subjectId,
  cohortId: QUERY.cohortId,
  view: 'MOVEMENTS',
};
describe('CourseAiCreditCursorStore', () => {
  let store: InstanceType<typeof CourseAiCreditCursorStore>;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        CourseAiCreditCursorStore,
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    store = TestBed.inject(CourseAiCreditCursorStore);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify({ ignoreCancelled: true }));
  function tick(): void {
    TestBed.inject(ApplicationRef).tick();
  }
  async function settle(): Promise<void> {
    await TestBed.inject(ApplicationRef).whenStable();
    tick();
  }
  function request(suffix: string): ReturnType<HttpTestingController['expectOne']> {
    return http.expectOne(req => req.url.endsWith('/credits/' + suffix));
  }
  it('advances across an empty candidate page and deduplicates by student without inventing a total', async () => {
    store.setStudentsQuery(QUERY);
    tick();
    request('students').flush({
      ...students,
      items: [],
      unconfirmed_candidates: 2,
      next_cursor: 'opaque/+',
    });
    await settle();
    expect(store.studentItems()).toEqual([]);
    expect(store.unconfirmedCandidates()).toBe(2);
    store.moreStudents();
    tick();
    const next = request('students');
    expect(next.request.params.get('cursor')).toBe('opaque/+');
    next.flush({ ...students, next_cursor: 'last' });
    await settle();
    store.moreStudents();
    tick();
    request('students').flush(students);
    await settle();
    expect(store.studentItems()).toHaveLength(students.items.length);
    expect(store.studentsNextCursor()).toBeNull();
  });
  it.each([
    { ...QUERY, subjectId: 'teacher-2' },
    { ...QUERY, cohortId: 'other' },
    { ...QUERY, from: '2026-10-01', to: '2026-10-23' },
    { ...QUERY, granularity: 'month' as const },
  ])('clears data when student-list context changes: %j', async query => {
    store.setStudentsQuery(QUERY);
    tick();
    request('students').flush({ ...students, next_cursor: 'old' });
    await settle();
    store.setStudentsQuery(query);
    expect(store.studentItems()).toEqual([]);
    expect(store.studentsNextCursor()).toBeNull();
    tick();
    const next = request('students');
    expect(next.request.params.has('cursor')).toBe(false);
    next.flush({ ...students, course_cohort_id: query.cohortId });
    await settle();
  });
  it('cancels in-flight pages, clears on logout and does not accept mismatched cohort responses', async () => {
    store.setStudentsQuery(QUERY);
    tick();
    const old = request('students');
    store.setStudentsQuery({ ...QUERY, cohortId: 'new' });
    tick();
    expect(old.cancelled).toBe(true);
    request('students').flush(students);
    await settle();
    expect(store.studentItems()).toEqual([]);
    store.setStudentsQuery(undefined);
    tick();
    http.expectNone(() => true);
  });
  it('preserves records and cursor after a 503 continuation and retries without duplicating records', async () => {
    store.setHistoryQuery(HISTORY);
    tick();
    request('history').flush({ ...history, next_cursor: 'continue' });
    await settle();
    store.moreHistory();
    tick();
    request('history').flush({}, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(store.historyItems()).toHaveLength(history.items.length);
    store.retryHistory();
    tick();
    const retry = request('history');
    expect(retry.request.params.get('cursor')).toBe('continue');
    retry.flush(history);
    await settle();
    expect(store.historyItems()).toHaveLength(history.items.length);
  });
  it.each([401, 403])('clears personal records after denied history access: %s', async status => {
    store.setHistoryQuery(HISTORY);
    tick();
    request('history').flush({ ...history, next_cursor: 'continue' });
    await settle();
    store.moreHistory();
    tick();
    request('history').flush({}, { status, statusText: 'Denied' });
    await settle();
    expect(store.historyItems()).toEqual([]);
    store.moreHistory();
    tick();
    http.expectNone(() => true);
  });
  it('resets an invalid cursor on 422 and requests the first history page again', async () => {
    store.setHistoryQuery(HISTORY);
    tick();
    request('history').flush({ ...history, next_cursor: 'expired' });
    await settle();
    store.moreHistory();
    tick();
    request('history').flush({}, { status: 422, statusText: 'Invalid cursor' });
    await settle();
    store.retryHistory();
    tick();
    const first = request('history');
    expect(first.request.params.has('cursor')).toBe(false);
    first.flush(history);
    await settle();
  });
  it('resets the cursor on view/student changes and retains null reservation evidence', async () => {
    store.setHistoryQuery(HISTORY);
    tick();
    request('history').flush({ ...history, next_cursor: 'old' });
    await settle();
    store.setHistoryQuery({ ...HISTORY, view: 'RESERVATIONS', studentId: reservations.student_id });
    expect(store.historyItems()).toEqual([]);
    tick();
    const next = request('history');
    expect(next.request.params.get('student_id')).toBe(reservations.student_id);
    expect(next.request.params.has('cursor')).toBe(false);
    next.flush(reservations);
    await settle();
    expect(store.historyItems()[0].postedDelta).toBeNull();
    expect(store.historyItems()[0].reservation?.releasedAmount).toBeNull();
  });
  it('atomically refreshes every loaded student page and keeps pagination available', async () => {
    store.setStudentsQuery(QUERY);
    tick();
    request('students').flush({ ...students, next_cursor: 'old-second' });
    await settle();
    store.moreStudents();
    tick();
    request('students').flush({
      ...students,
      items: [{ ...students.items[0], student_id: 'second' }],
      next_cursor: 'old-third',
    });
    await settle();
    const previous = store.studentItems();
    store.refreshStudentsInBackground();
    tick();
    expect(store.studentItems()).toEqual(previous);
    const first = request('students');
    expect(first.request.params.has('cursor')).toBe(false);
    first.flush({ ...students, next_cursor: 'fresh-second' });
    // The async resource requests continuation before Angular becomes stable.
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    const second = request('students');
    expect(second.request.params.get('cursor')).toBe('fresh-second');
    expect(store.studentItems()).toEqual(previous);
    second.flush({
      ...students,
      items: [{ ...students.items[0], student_id: 'second' }],
      next_cursor: 'fresh-third',
    });
    await settle();
    expect(store.studentItems()).toHaveLength(students.items.length + 1);
    expect(store.studentsNextCursor()).toBe('fresh-third');
    store.moreStudents();
    tick();
    const next = request('students');
    expect(next.request.params.get('cursor')).toBe('fresh-third');
    next.flush(students);
    await settle();
  });
  it('cancels an in-flight snapshot before a write so an older page never lands', async () => {
    store.setStudentsQuery(QUERY);
    tick();
    request('students').flush(students);
    await settle();
    store.refreshStudentsInBackground();
    tick();
    const stale = request('students');
    store.refreshStudents();
    tick();
    expect(stale.cancelled).toBe(true);
    request('students').flush(students);
    await settle();
    expect(store.studentItems()).toHaveLength(students.items.length);
  });
  it('restarts from the first page when a page rejects a repeated cursor', async () => {
    store.setStudentsQuery(QUERY);
    tick();
    request('students').flush({ ...students, next_cursor: 'same' });
    await settle();
    store.moreStudents();
    tick();
    request('students').flush({ ...students, next_cursor: 'same' });
    await settle();
    expect(store.studentsPage.error()).toBeInstanceOf(Error);
    store.retryStudents();
    tick();
    const first = request('students');
    expect(first.request.params.has('cursor')).toBe(false);
    first.flush(students);
    await settle();
  });
  it('publishes nothing when a later page of a background refresh fails', async () => {
    store.setStudentsQuery(QUERY);
    tick();
    request('students').flush({ ...students, next_cursor: 'old-second' });
    await settle();
    store.moreStudents();
    tick();
    request('students').flush({
      ...students,
      items: [{ ...students.items[0], student_id: 'second' }],
      next_cursor: null,
    });
    await settle();
    const previous = store.studentItems();
    store.refreshStudentsInBackground();
    tick();
    request('students').flush({
      ...students,
      items: [{ ...students.items[0], student_id: 'replaced' }],
      next_cursor: 'fresh-second',
    });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    request('students').flush({}, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(store.studentItems()).toEqual(previous);
    expect(store.studentItems().some(item => item.studentId === 'replaced')).toBe(false);
  });
  it('keeps the previous snapshot on a background 503, cancels on context changes and clears denied data', async () => {
    store.setStudentsQuery(QUERY);
    tick();
    request('students').flush(students);
    await settle();
    const previous = store.studentItems();
    store.refreshStudentsInBackground();
    tick();
    request('students').flush({}, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(store.studentItems()).toEqual(previous);
    store.refreshStudentsInBackground();
    tick();
    const old = request('students');
    store.setStudentsQuery({ ...QUERY, cohortId: 'other' });
    tick();
    expect(old.cancelled).toBe(true);
    request('students').flush({ ...students, course_cohort_id: 'other' });
    await settle();
    store.refreshStudentsInBackground();
    tick();
    request('students').flush({}, { status: 403, statusText: 'Denied' });
    await settle();
    expect(store.studentItems()).toEqual([]);
    store.refreshStudentsInBackground();
    tick();
    http.expectNone(() => true);
  });
});
