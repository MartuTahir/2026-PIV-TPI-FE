import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import {
  OwnCourseRef,
  StudentCourseRef,
  StudentProgressService,
  studentLevelEndpoint,
  studentProgressEndpoint,
} from './student-progress.service';

const flushEnvelope = (http: HttpTestingController, url: string, data: unknown): void => {
  http.expectOne(url).flush({ data, success: true, timestamp: '2026-10-23T00:00:00Z' });
};

const settle = async (): Promise<void> => {
  await new Promise(resolve => setTimeout(resolve));
  TestBed.tick();
};

describe('student progress endpoints', () => {
  it('studentProgressEndpoint_idsWithReservedCharacters_encodesThem', () => {
    // GIVEN / WHEN / THEN
    expect(studentProgressEndpoint({ courseId: 'c/1', studentId: 's 1' })).toBe(
      '/roadmap/courses/c%2F1/students/s%201/progress',
    );
  });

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
});
