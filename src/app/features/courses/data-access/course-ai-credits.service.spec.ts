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
});
