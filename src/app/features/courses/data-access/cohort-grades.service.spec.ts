import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApplicationRef, signal } from '@angular/core';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../core/i18n/i18n-testing';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import {
  AttemptHistoryQuery,
  CourseGradeBreakdown,
  GradebookColumn,
  GradebookSnapshot,
} from './cohort-grades.models';
import { CohortGradesService } from './cohort-grades.service';

const roadmapUrl = '/api/roadmap/courses/cohort-1';
const participantsUrl = '/api/course/course-cohorts/cohort-1/participants';
const matrixUrl = '/api/engine-challenge/courses/cohort-1/grades/matrix';

const roadmap = {
  success: true,
  timestamp: '2026-10-17T10:00:00Z',
  data: {
    id: 'roadmap-1',
    course_id: 'cohort-1',
    sections: [
      {
        id: 's1',
        name: 'Unit 1',
        sort_order: 1,
        nodes: [
          { id: 'n1', name: 'Loops', sort_order: 1, mandatory: true, challenge_id: 'c1' },
          { id: 'n2', name: 'Extra', sort_order: 2, mandatory: false, challenge_id: 'c2' },
        ],
      },
    ],
  },
};

const participant = (userId: string, name: string): object => ({
  id: 'enrollment-' + userId,
  user_id: userId,
  full_name: name,
  email: userId + '@utn.edu.ar',
  role: 'STUDENT',
  status: 'VALIDATED',
});

describe('CohortGradesService', () => {
  let service: CohortGradesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideFakeI18n(),
      ],
    });
    service = TestBed.inject(CohortGradesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('loads only the authenticated student history of the current course and reacts to scope changes', async () => {
    const course = signal<string | undefined>(undefined);
    const resource = TestBed.runInInjectionContext(() => service.ownBreakdown(course));
    TestBed.tick();
    http.expectNone(request => request.url.includes('/grade/breakdown'));
    course.set('cohort-1');
    TestBed.tick();
    const request = http.expectOne(
      '/api/engine-challenge/courses/cohort-1/students/me/grade/breakdown',
    );
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.method).toBe('GET');
    request.flush({ student_id: 'own-student', challenges: [] });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.studentId).toBe('own-student');
    course.set('cohort-2');
    TestBed.tick();
    expect(resource.hasValue()).toBe(false);
    http
      .expectOne('/api/engine-challenge/courses/cohort-2/students/me/grade/breakdown')
      .flush({ student_id: 'own-student', challenges: [] });
    resource.destroy();
  });

  const historyUrl = '/api/engine-challenge/courses/cohort-1/students/me/grade/attempt-history';
  const historyPage = {
    data: [],
    pagination: { page: 0, page_size: 8, total_items: 0, total_pages: 0 },
    summary: {
      student_id: 'own-student',
      final_score: 75,
      status: 'APPROVED',
      rule: 'BEST',
      approval_threshold: 60,
      calculated_at: null,
      challenges_total: 12,
      challenges_passed: 7,
      mandatory_total: 8,
      mandatory_passed: 5,
      pending_correction: 1,
      xp: 1200,
      coins: 340,
    },
    success: true,
    timestamp: '2026-11-06T10:00:00Z',
  };

  describe('ownAttemptHistory', () => {
    it('waits for a course, then asks the first page quietly with only page and page size', async () => {
      const query = signal<AttemptHistoryQuery | undefined>({
        courseId: undefined,
        page: 0,
        pageSize: 8,
      });
      const resource = TestBed.runInInjectionContext(() => service.ownAttemptHistory(query));
      TestBed.tick();
      http.expectNone(request => request.url.includes('/attempt-history'));
      query.set({ courseId: 'cohort-1', page: 0, pageSize: 8, search: '   ' });
      TestBed.tick();
      const request = http.expectOne(request => request.url === historyUrl);
      expect(request.request.params.keys().sort()).toEqual(['page', 'page_size']);
      expect(request.request.params.get('page')).toBe('0');
      expect(request.request.params.get('page_size')).toBe('8');
      expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      request.flush(historyPage);
      await TestBed.inject(ApplicationRef).whenStable();
      expect(resource.value()?.summary.finalScore).toBe(75);
      expect(resource.value()?.summary).toMatchObject({
        challengesTotal: 12,
        challengesPassed: 7,
        mandatoryTotal: 8,
        mandatoryPassed: 5,
        pendingCorrection: 1,
      });
      expect(resource.value()?.pagination.totalPages).toBe(0);
      resource.destroy();
    });

    it('sends the filters exactly as the contract expects and refetches when they change', () => {
      const query = signal<AttemptHistoryQuery>({ courseId: 'cohort-1', page: 0, pageSize: 8 });
      const resource = TestBed.runInInjectionContext(() => service.ownAttemptHistory(query));
      TestBed.tick();
      http.expectOne(request => request.url === historyUrl).flush(historyPage);
      query.set({
        courseId: 'cohort-1',
        page: 2,
        pageSize: 6,
        search: ' bucles ',
        state: 'pendingCorrection',
        type: 'THEORETICAL',
      });
      TestBed.tick();
      const request = http.expectOne(request => request.url === historyUrl);
      const params = request.request.params;
      expect(params.get('page')).toBe('2');
      expect(params.get('page_size')).toBe('6');
      expect(params.get('search')).toBe('bucles');
      expect(params.get('state')).toBe('pendingCorrection');
      expect(params.get('type')).toBe('THEORETICAL');
      expect(params.has('challenge_id')).toBe(false);
      request.flush(historyPage);
      resource.destroy();
    });

    it('sends the deep-link challenge and exposes the focus answer', async () => {
      const query = signal<AttemptHistoryQuery>({
        courseId: 'cohort-1',
        page: 0,
        pageSize: 8,
        challengeId: 'c-42',
      });
      const resource = TestBed.runInInjectionContext(() => service.ownAttemptHistory(query));
      TestBed.tick();
      const request = http.expectOne(request => request.url === historyUrl);
      expect(request.request.params.get('challenge_id')).toBe('c-42');
      expect(request.request.params.has('state')).toBe(false);
      expect(request.request.params.has('type')).toBe(false);
      request.flush({ ...historyPage, focus: { found: true, page: 1, index: 3 } });
      await TestBed.inject(ApplicationRef).whenStable();
      expect(resource.value()?.focus).toEqual({ found: true, page: 1, index: 3 });
      resource.destroy();
    });
  });

  const participantsPage = (page: number): TestRequest =>
    http.expectOne(
      request =>
        request.url === participantsUrl &&
        request.params.get('role') === 'STUDENT' &&
        request.params.get('page') === String(page) &&
        request.params.get('size') === '100',
    );

  it('loads roadmap and every roster page, then the whole cohort matrix scoped to its challenges', () => {
    let result: GradebookSnapshot | undefined;
    service.loadGradebook({ cohortId: 'cohort-1' }).subscribe(value => (result = value));

    const roadmapRequest = http.expectOne(roadmapUrl);
    expect(roadmapRequest.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    roadmapRequest.flush(roadmap);
    participantsPage(0).flush({
      content: [participant('u2', 'Zoe')],
      page: 0,
      size: 100,
      total_elements: 2,
      total_pages: 2,
    });
    participantsPage(1).flush({
      content: [participant('u1', 'Ana')],
      page: 1,
      size: 100,
      total_elements: 2,
      total_pages: 2,
    });

    const matrixRequest = http.expectOne(request => request.url === matrixUrl);
    expect(matrixRequest.request.method).toBe('POST');
    expect(matrixRequest.request.urlWithParams).toBe(matrixUrl);
    expect(matrixRequest.request.body).toEqual({
      challenge_ids: ['c1', 'c2'],
      mandatory_challenge_ids: ['c1'],
    });
    matrixRequest.flush({
      course_id: 'cohort-1',
      calculated_at: '2026-10-17T10:00:00',
      rule: 'AVERAGE_MANDATORY',
      approval_threshold: 60,
      challenges: [
        {
          challenge_id: 'c1',
          title: 'Loops TP',
          content_type: 'PRACTICAL',
          mandatory: true,
          weight: 1,
          approval_threshold: 60,
        },
      ],
      rows: [
        {
          student_id: 'u1',
          final_score: 80,
          status: 'APPROVED',
          cells: [
            {
              challenge_id: 'c1',
              counted_score: 80,
              counted_attempt_id: 'a1',
              verdict: 'PASSED',
              status: 'COMPLETED',
              attempts_used: 1,
              pending_correction: false,
            },
          ],
        },
      ],
    });

    expect(result?.students.map(student => student.fullName)).toEqual(['Ana', 'Zoe']);
    // c2 is on the roadmap but Motor did not grade it (e.g. a draft), so it is not a column.
    expect(result?.columns.map(column => [column.challengeId, column.title])).toEqual([
      ['c1', 'Loops TP'],
    ]);
    expect(result?.matrix?.rows[0]).toMatchObject({ studentId: 'u1', finalScore: 80 });
  });

  it('keeps the request line short however many challenges the course has', () => {
    const nodes = Array.from({ length: 120 }, (_, index) => ({
      id: 'n' + index,
      name: 'Challenge ' + index,
      sort_order: index + 1,
      mandatory: true,
      challenge_id: '00000000-0000-4000-8000-' + String(index).padStart(12, '0'),
    }));
    const largeRoadmap = {
      ...roadmap,
      data: { ...roadmap.data, sections: [{ id: 's1', name: 'Unit 1', sort_order: 1, nodes }] },
    };
    service.loadGradebook({ cohortId: 'cohort-1' }).subscribe();

    http.expectOne(roadmapUrl).flush(largeRoadmap);
    participantsPage(0).flush({
      content: [],
      page: 0,
      size: 100,
      total_elements: 0,
      total_pages: 1,
    });

    const matrixRequest = http.expectOne(request => request.url === matrixUrl);
    expect(matrixRequest.request.method).toBe('POST');
    // Gateway rejects a request line over 4096 bytes with 414: nothing of the scope goes in the URL.
    expect(matrixRequest.request.urlWithParams).toBe(matrixUrl);
    const body = matrixRequest.request.body as {
      challenge_ids: string[];
      mandatory_challenge_ids: string[];
    };
    expect(body.challenge_ids).toHaveLength(120);
    expect(body.mandatory_challenge_ids).toHaveLength(120);
    matrixRequest.flush({
      course_id: 'cohort-1',
      calculated_at: null,
      rule: 'AVERAGE_MANDATORY',
      approval_threshold: 60,
      challenges: [],
      rows: [],
    });
  });

  it('treats a cohort without a roadmap as having nothing to grade and does not ask Motor', () => {
    let result: GradebookSnapshot | undefined;
    service.loadGradebook({ cohortId: 'cohort-1' }).subscribe(value => (result = value));

    http
      .expectOne(roadmapUrl)
      .flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });
    participantsPage(0).flush({
      content: [],
      page: 0,
      size: 100,
      total_elements: 0,
      total_pages: 0,
    });

    expect(result).toEqual({ columns: [], students: [], matrix: null });
  });

  it('fails when the roadmap fails for any other reason', () => {
    let failed: unknown;
    service
      .loadGradebook({ cohortId: 'cohort-1' })
      .subscribe({ error: (error: unknown) => (failed = error) });

    const roster = participantsPage(0);
    http.expectOne(roadmapUrl).flush({}, { status: 500, statusText: 'Server Error' });

    expect(failed).toBeTruthy();
    // The roster read is dropped too: a failed gradebook loads nothing else.
    expect(roster.cancelled).toBe(true);
  });

  it('rejects an inconsistent roster page instead of showing a partial gradebook', () => {
    let failed: unknown;
    service
      .loadGradebook({ cohortId: 'cohort-1' })
      .subscribe({ error: (error: unknown) => (failed = error) });

    http.expectOne(roadmapUrl).flush(roadmap);
    participantsPage(0).flush({
      content: [],
      page: 0,
      size: 100,
      total_elements: 5,
      total_pages: 2,
    });

    expect(failed).toBeInstanceOf(Error);
  });

  it('reads one student breakdown scoped to the gradebook columns', () => {
    let result: CourseGradeBreakdown | undefined;
    service
      .loadBreakdown({
        cohortId: 'cohort-1',
        studentId: 'u1',
        columns: [
          {
            challengeId: 'c1',
            title: 'Loops',
            sectionId: 's1',
            sectionName: 'Unit 1',
            mandatory: false,
            approvalThreshold: null,
          },
        ],
      })
      .subscribe(value => (result = value));

    const request = http.expectOne(
      req => req.url === '/api/engine-challenge/courses/cohort-1/students/u1/grade/breakdown',
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.params.keys()).toEqual([]);
    expect(request.request.body).toEqual({ challenge_ids: ['c1'] });
    request.flush({
      student_id: 'u1',
      final_score: 80,
      status: 'APPROVED',
      rule: 'AVERAGE_ALL',
      approval_threshold: 60,
      calculated_at: null,
      challenges: [],
    });

    expect(result).toMatchObject({ studentId: 'u1', finalScore: 80, approvalThreshold: 60 });
  });

  it('reads the roadmap and then the breakdown of one student for the staff view', async () => {
    const target = signal<{ cohortId: string; studentId: string } | undefined>(undefined);
    const resource = TestBed.runInInjectionContext(() => service.studentBreakdown(target));
    TestBed.tick();
    http.expectNone(roadmapUrl);

    target.set({ cohortId: 'cohort-1', studentId: 'u1' });
    TestBed.tick();
    http.expectOne(roadmapUrl).flush(roadmap);
    const request = http.expectOne(
      req => req.url === '/api/engine-challenge/courses/cohort-1/students/u1/grade/breakdown',
    );
    // The staff view goes through the same POST read, so its scope is in the body too.
    expect(request.request.method).toBe('POST');
    expect(request.request.params.keys()).toEqual([]);
    expect(request.request.body).toEqual({
      challenge_ids: ['c1', 'c2'],
      mandatory_challenge_ids: ['c1'],
    });
    request.flush({
      student_id: 'u1',
      final_score: 80,
      status: 'APPROVED',
      rule: 'AVERAGE_ALL',
      approval_threshold: 60,
      calculated_at: null,
      challenges: [],
    });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()).toMatchObject({ studentId: 'u1', finalScore: 80 });
  });

  it('does not ask Motor for the breakdown of a cohort that has no roadmap', async () => {
    const resource = TestBed.runInInjectionContext(() =>
      service.studentBreakdown(() => ({ cohortId: 'cohort-1', studentId: 'u1' })),
    );
    TestBed.tick();
    http.expectOne(roadmapUrl).flush({}, { status: 404, statusText: 'Not Found' });
    await TestBed.inject(ApplicationRef).whenStable();

    http.expectNone(req => req.url.includes('/grade/breakdown'));
    expect(resource.value()).toBeUndefined();
    expect(resource.error()).toBeUndefined();
  });

  describe('scope in the request body (414 URI Too Long)', () => {
    const columnsFor = (count: number, mandatoryEvery = 0): GradebookColumn[] =>
      Array.from({ length: count }, (_, index) => ({
        challengeId: 'challenge-' + index,
        title: 'Challenge ' + index,
        sectionId: 's1',
        sectionName: 'Unit 1',
        mandatory: mandatoryEvery > 0 && index % mandatoryEvery === 0,
        approvalThreshold: null,
      }));

    it('sends the 37 challenges of a large commission in the body, keeping the URL short', () => {
      service
        .loadBreakdown({ cohortId: 'cohort-1', studentId: 'u1', columns: columnsFor(37, 2) })
        .subscribe();

      const request = http.expectOne(
        req => req.url === '/api/engine-challenge/courses/cohort-1/students/u1/grade/breakdown',
      );
      expect(request.request.method).toBe('POST');
      expect(request.request.urlWithParams).toBe(
        '/api/engine-challenge/courses/cohort-1/students/u1/grade/breakdown',
      );
      const body = request.request.body as {
        challenge_ids: string[];
        mandatory_challenge_ids: string[];
      };
      expect(body.challenge_ids).toHaveLength(37);
      expect(body.mandatory_challenge_ids).toHaveLength(19);
      request.flush({ student_id: 'u1', challenges: [] });
    });

    it('omits the mandatory list when no challenge is mandatory', () => {
      service
        .loadBreakdown({ cohortId: 'cohort-1', studentId: 'u1', columns: columnsFor(3) })
        .subscribe();

      const request = http.expectOne(req => req.url.endsWith('/students/u1/grade/breakdown'));
      expect(request.request.body).toEqual({
        challenge_ids: ['challenge-0', 'challenge-1', 'challenge-2'],
      });
      expect(Object.keys(request.request.body as object)).not.toContain('mandatory_challenge_ids');
      request.flush({ student_id: 'u1', challenges: [] });
    });

    it('never sends camelCase keys to Motor', () => {
      service
        .loadBreakdown({ cohortId: 'cohort-1', studentId: 'u1', columns: columnsFor(2, 1) })
        .subscribe();

      const request = http.expectOne(req => req.url.endsWith('/students/u1/grade/breakdown'));
      const keys = Object.keys(request.request.body as object);
      expect(keys).toEqual(['challenge_ids', 'mandatory_challenge_ids']);
      expect(keys).not.toContain('challengeIds');
      request.flush({ student_id: 'u1', challenges: [] });
    });

    it('keeps the error toast silenced on the POST read', () => {
      service
        .loadBreakdown({ cohortId: 'cohort-1', studentId: 'u1', columns: columnsFor(1) })
        .subscribe();

      const request = http.expectOne(req => req.url.endsWith('/students/u1/grade/breakdown'));
      expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      request.flush({ student_id: 'u1', challenges: [] });
    });
  });
});
