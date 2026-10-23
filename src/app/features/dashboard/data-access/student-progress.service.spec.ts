import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  OwnCourseRef,
  StudentCourseRef,
  StudentProgressService,
  studentLevelEndpoint,
} from './student-progress.service';

const flushEnvelope = (http: HttpTestingController, url: string, data: unknown): void => {
  http.expectOne(url).flush({ data, success: true, timestamp: '2026-10-23T00:00:00Z' });
};

const settle = async (): Promise<void> => {
  await new Promise(resolve => setTimeout(resolve));
  TestBed.tick();
};

describe('student progress endpoints', () => {
  it('studentLevelEndpoint_ownStudent_usesMe', () => {
    // GIVEN / WHEN / THEN
    expect(studentLevelEndpoint({ courseId: 'c-1' })).toBe(
      '/roadmap/courses/c-1/students/me/level',
    );
  });

  it('studentLevelEndpoint_staffRead_usesTheStudentId', () => {
    // GIVEN / WHEN / THEN
    expect(studentLevelEndpoint({ courseId: 'c-1', studentId: 's-1' })).toBe(
      '/roadmap/courses/c-1/students/s-1/level',
    );
  });
});

describe('StudentProgressService', () => {
  let service: StudentProgressService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(StudentProgressService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('progressResource_noStudentYet_sendsNoRequest', () => {
    // GIVEN
    const ref = signal<StudentCourseRef | undefined>(undefined);

    // WHEN
    TestBed.runInInjectionContext(() => service.progressResource(ref));
    TestBed.tick();

    // THEN
    http.expectNone(() => true);
  });

  it('progressResource_studentKnown_mapsXpLivesStreakAndNodes', async () => {
    // GIVEN
    const ref = signal<StudentCourseRef | undefined>({ courseId: 'c-1', studentId: 's-1' });
    const progress = TestBed.runInInjectionContext(() => service.progressResource(ref));

    // WHEN
    TestBed.tick();
    flushEnvelope(http, '/api/roadmap/courses/c-1/students/s-1/progress', {
      studentId: 's-1',
      courseId: 'c-1',
      xpTotal: 1240,
      currentLives: 2,
      currentStreak: 4,
      maxStreak: 9,
      nodes: [
        { nodeId: 'n-1', status: 'completed' },
        { nodeId: 'n-2', status: 'locked', blockReason: 'no_lives' },
      ],
    });
    await settle();

    // THEN
    expect(progress.value()?.xpTotal).toBe(1240);
    expect(progress.value()?.currentLives).toBe(2);
    expect(progress.value()?.currentStreak).toBe(4);
    expect(progress.value()?.maxStreak).toBe(9);
    expect(progress.value()?.nodes.map(node => node.status)).toEqual(['completed', 'locked']);
    expect(progress.value()?.nodes[1]?.blockReason).toBe('no_lives');
  });

  it('progressResource_olderBackendWithoutStreak_defaultsToZero', async () => {
    // GIVEN
    const ref = signal<StudentCourseRef | undefined>({ courseId: 'c-1', studentId: 's-1' });
    const progress = TestBed.runInInjectionContext(() => service.progressResource(ref));

    // WHEN
    TestBed.tick();
    flushEnvelope(http, '/api/roadmap/courses/c-1/students/s-1/progress', {
      studentId: 's-1',
      courseId: 'c-1',
      xpTotal: 10,
      currentLives: 3,
      nodes: [],
    });
    await settle();

    // THEN
    expect(progress.value()?.currentStreak).toBe(0);
    expect(progress.value()?.maxStreak).toBe(0);
  });

  it('levelResource_ownStudent_readsMeAndMapsTheLevel', async () => {
    // GIVEN
    const ref = signal<OwnCourseRef | undefined>({ courseId: 'c-1' });
    const level = TestBed.runInInjectionContext(() => service.levelResource(ref));

    // WHEN
    TestBed.tick();
    flushEnvelope(http, '/api/roadmap/courses/c-1/students/me/level', {
      level: 7,
      totalXp: 1240,
      currentLevelXp: 1000,
      nextLevelXp: 1400,
      xpToNextLevel: 160,
      maxLevel: false,
    });
    await settle();

    // THEN
    expect(level.value()).toEqual({
      level: 7,
      totalXp: 1240,
      currentLevelXp: 1000,
      nextLevelXp: 1400,
      xpToNextLevel: 160,
      maxLevel: false,
    });
  });

  it('levelResource_maxLevel_keepsTheNextLevelFieldsNull', async () => {
    // GIVEN
    const ref = signal<StudentCourseRef | undefined>({ courseId: 'c-1', studentId: 's-1' });
    const level = TestBed.runInInjectionContext(() => service.levelResource(ref));

    // WHEN
    TestBed.tick();
    flushEnvelope(http, '/api/roadmap/courses/c-1/students/s-1/level', {
      level: 20,
      totalXp: 90000,
      currentLevelXp: 85000,
      maxLevel: true,
    });
    await settle();

    // THEN
    expect(level.value()?.maxLevel).toBe(true);
    expect(level.value()?.nextLevelXp).toBeNull();
    expect(level.value()?.xpToNextLevel).toBeNull();
  });

  const EMPTY_PROGRESS = {
    data: { studentId: 's-1', courseId: 'c-1', xpTotal: 0, currentLives: 3, nodes: [] },
  };

  it('progressResource_studentWithSeveralGroups_sendsTheGroupAndStaysQuiet', async () => {
    // GIVEN
    const ref = signal<StudentCourseRef | undefined>({
      courseId: 'c-1',
      studentId: 's-1',
      groupId: 'g-2',
    });
    TestBed.runInInjectionContext(() => service.progressResource(ref));

    // WHEN
    TestBed.tick();
    const request = http.expectOne(
      req =>
        req.url === '/api/roadmap/courses/c-1/students/s-1/progress' &&
        req.params.get('group_id') === 'g-2',
    );

    // THEN
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush(EMPTY_PROGRESS);
    await settle();
  });

  it('progressResource_noGroup_sendsNoGroupParameter', async () => {
    // GIVEN
    const ref = signal<StudentCourseRef | undefined>({ courseId: 'c-1', studentId: 's-1' });
    TestBed.runInInjectionContext(() => service.progressResource(ref));

    // WHEN
    TestBed.tick();
    const request = http.expectOne('/api/roadmap/courses/c-1/students/s-1/progress');

    // THEN
    expect(request.request.params.has('group_id')).toBe(false);
    request.flush(EMPTY_PROGRESS);
    await settle();
  });

  const FAILURES: readonly (readonly [string, number, string])[] = [
    ['the student must pick a group', 400, 'group.selection-required'],
    ['the student is not enrolled', 403, 'student.not-enrolled'],
    ['the service is unavailable', 503, 'service.unavailable'],
  ];

  for (const [name, status, code] of FAILURES) {
    it(`progressResource_${name.replaceAll(' ', '_')}_keepsTheErrorAndNoValueWithoutToast`, async () => {
      // GIVEN
      const ref = signal<StudentCourseRef | undefined>({ courseId: 'c-1', studentId: 's-1' });
      const progress = TestBed.runInInjectionContext(() => service.progressResource(ref));

      // WHEN
      TestBed.tick();
      const request = http.expectOne('/api/roadmap/courses/c-1/students/s-1/progress');
      request.flush({ code }, { status, statusText: code });
      await settle();

      // THEN
      expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      expect(progress.error()).toBeTruthy();
      expect(progress.hasValue()).toBe(false);
    });
  }

  it('levelResource_notEnrolled_keepsTheErrorWithoutToast', async () => {
    // GIVEN
    const ref = signal<OwnCourseRef | undefined>({ courseId: 'c-1' });
    const level = TestBed.runInInjectionContext(() => service.levelResource(ref));

    // WHEN
    TestBed.tick();
    const request = http.expectOne('/api/roadmap/courses/c-1/students/me/level');
    request.flush({ code: 'student.not-enrolled' }, { status: 403, statusText: 'Forbidden' });
    await settle();

    // THEN
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(level.error()).toBeTruthy();
    expect(level.hasValue()).toBe(false);
  });
});
