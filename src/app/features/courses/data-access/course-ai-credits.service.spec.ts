import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import summary from '../testing/credits/professor-summary.json';
import students from '../testing/credits/professor-students.json';
import student from '../testing/credits/professor-student.json';
import history from '../testing/credits/professor-history.json';
import type { CourseCreditQuery } from './course-ai-credit.models';
import { CourseAiCreditsService } from './course-ai-credits.service';

const BASE = '/api/llm/courses/' + summary.course_cohort_id + '/ai-consumption/credits';
describe('CourseAiCreditsService', () => {
  let http: HttpTestingController;
  let service: CourseAiCreditsService;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(CourseAiCreditsService);
  });
  afterEach(() => http.verify({ ignoreCancelled: true }));
  function tick(): void {
    TestBed.inject(ApplicationRef).tick();
  }
  it('reads the authoritative credit pool without dates or fabricated identity', async () => {
    const query = signal<CourseCreditQuery>({
      subjectId: 'teacher',
      cohortId: 'cohort',
      granularity: 'day',
    });
    const pool = TestBed.runInInjectionContext(() => service.poolResource(query));
    tick();
    const req = http.expectOne('/api/llm/courses/cohort/ai-budget/credits');
    expect(req.request.params.keys()).toEqual([]);
    expect(req.request.headers.has('X-User-Id')).toBe(false);
    req.flush({
      configured: false,
      distributable_credits: '0',
      available: { credits: '-10', exact_credits: '-10' },
    });
    await Promise.resolve();
    tick();
    expect(pool.value()?.configured).toBe(false);
    expect(pool.value()?.distributableCredits).toBe('0');
    expect(pool.value()?.available.credits).toBe('-10');
  });
  it('queries only the four professor endpoints, translates wire keys and never sends a fabricated identity', async () => {
    const query = signal<CourseCreditQuery>({
      subjectId: 'session-only',
      cohortId: summary.course_cohort_id,
      from: '2026-10-01',
      to: '2026-10-23',
      granularity: 'week',
    });
    const resources = TestBed.runInInjectionContext(() => [
      service.summaryResource(query),
      service.studentsResource(() => ({ ...query(), cursor: 'opaque/+' })),
      service.studentResource(() => ({ ...query(), studentId: student.student_id })),
      service.historyResource(() => ({
        ...query(),
        studentId: student.student_id,
        view: 'MOVEMENTS',
      })),
    ]);
    tick();
    const requests = http.match(() => true);
    expect(requests).toHaveLength(4);
    for (const request of requests) {
      expect(request.request.method).toBe('GET');
      expect(request.request.url).toMatch(/^\/api\/llm\/courses\//);
      expect(request.request.headers.has('X-User-Id')).toBe(false);
      expect(request.request.params.has('subjectId')).toBe(false);
      expect(request.request.params.has('subject_id')).toBe(false);
      expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      expect(request.request.params.get('from')).toBe('2026-10-01');
      if (request.request.url === BASE) request.flush(summary);
      else if (request.request.url === BASE + '/students') {
        expect(request.request.params.get('cursor')).toBe('opaque/+');
        request.flush(students);
      } else if (request.request.url === BASE + '/history') {
        expect(request.request.params.get('student_id')).toBe(student.student_id);
        expect(request.request.params.has('granularity')).toBe(false);
        request.flush({ ...history, student_id: student.student_id });
      } else request.flush(student);
    }
    await TestBed.inject(ApplicationRef).whenStable();
    tick();
    expect(resources.every(resource => resource.status() === 'resolved')).toBe(true);
    expect(resources[0].value()).toMatchObject({
      courseCohortId: summary.course_cohort_id,
      financial: { balance: { available: { exactCredits: '42000.000' } } },
    });
  });
  it('pauses requests without a session/cohort and cancels obsolete cohort reads', () => {
    const query = signal<CourseCreditQuery | undefined>(undefined);
    TestBed.runInInjectionContext(() => service.summaryResource(query));
    tick();
    http.expectNone(() => true);
    query.set({ subjectId: 's1', cohortId: summary.course_cohort_id, granularity: 'day' });
    tick();
    const old = http.expectOne(req => req.url === BASE);
    query.set({ subjectId: 's2', cohortId: 'next-cohort', granularity: 'day' });
    tick();
    expect(old.cancelled).toBe(true);
    http
      .expectOne(req => req.url === '/api/llm/courses/next-cohort/ai-consumption/credits')
      .flush({ ...summary, course_cohort_id: 'next-cohort' });
    query.set(undefined);
    tick();
    http.expectNone(() => true);
  });
  it('rejects a repeated cursor without publishing a partial refresh', async () => {
    const query: CourseCreditQuery = {
      subjectId: 'teacher',
      cohortId: summary.course_cohort_id,
      granularity: 'day',
    };
    const snapshot = TestBed.runInInjectionContext(() =>
      service.studentsSnapshotResource(() => ({ query, pageCount: 3, revision: 1 })),
    );
    tick();
    http
      .expectOne(req => req.url === BASE + '/students')
      .flush({ ...students, next_cursor: 'loop' });
    await Promise.resolve();
    tick();
    http
      .expectOne(req => req.url === BASE + '/students')
      .flush({ ...students, next_cursor: 'loop' });
    await TestBed.inject(ApplicationRef).whenStable();
    tick();
    expect(snapshot.status()).toBe('error');
    expect(snapshot.hasValue()).toBe(false);
  });
  it('cancels an obsolete snapshot without exposing its abort as a current error', async () => {
    const query = signal({
      query: {
        subjectId: 'teacher',
        cohortId: summary.course_cohort_id,
        granularity: 'day' as const,
      },
      pageCount: 1,
      revision: 1,
    });
    const snapshot = TestBed.runInInjectionContext(() => service.studentsSnapshotResource(query));
    tick();
    const old = http.expectOne(req => req.url === BASE + '/students');
    query.update(value => ({ ...value, revision: 2 }));
    tick();
    expect(old.cancelled).toBe(true);
    http.expectOne(req => req.url === BASE + '/students').flush(students);
    await TestBed.inject(ApplicationRef).whenStable();
    tick();
    expect(snapshot.status()).toBe('resolved');
    expect(snapshot.error()).toBeUndefined();
  });
});
