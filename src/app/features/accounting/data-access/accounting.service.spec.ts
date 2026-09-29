import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { Observable, of, throwError } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { User } from '../../auth/data-access/auth.models';
import { AccountingApiService } from './accounting-http/accounting-api.service';
import { BackendAccountState } from './accounting-http/backend-accounting.dto';
import { AccountingService } from './accounting.service';
import { getAvailableQuantity } from './accounting-stock';
import { USER_ACCOUNTING_MOCK } from './accounting.mock';
import { CourseAccounting, AccountingChallengeType } from './accounting.models';
import {
  BackendCourseEnrollment,
  CourseEnrollmentsApiService,
} from './course-http/course-enrollments-api.service';
import { RoadmapProgressApiService } from './roadmap-http/roadmap-progress-api.service';

const unavailable = (): Observable<never> =>
  throwError(() => new HttpErrorResponse({ status: 404 }));

describe('AccountingService', () => {
  let service: AccountingService;
  const ANGULAR = 'course-angular-advanced';

  const course = (id: string): CourseAccounting => {
    const found = service.userAccounting.value()?.courses.find(c => c.courseId === id);
    if (!found) throw new Error(`Course ${id} not found`);
    return found;
  };
  const slotIds = (courseId: string, type: AccountingChallengeType): (string | null)[] =>
    course(courseId)
      .equippedItems.find(g => g.challengeType === type)
      ?.slots.map(slot => slot?.id ?? null) ?? [];
  const available = (itemId: string): number => getAvailableQuantity(course(ANGULAR), itemId);

  beforeEach(async () => {
    // Accounting and Roadmap are unreachable: every course keeps its mock values.
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AccountingApiService,
          useValue: { getMyAccount: unavailable, getMyItems: unavailable },
        },
        { provide: RoadmapProgressApiService, useValue: { getCourseXp: unavailable } },
        { provide: AuthService, useValue: { currentUser: signal<User | null>(null) } },
        { provide: CourseEnrollmentsApiService, useValue: { getMyEnrollments: unavailable } },
      ],
    });
    service = TestBed.inject(AccountingService);
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
  });

  it('consumes available stock when equipping, without touching the owned quantity', () => {
    // Estrella de bonus: owned 2, already equipped once in Prácticos.
    expect(available('ang-2')).toBe(1);

    const equipped = service.equipItem({
      courseId: ANGULAR,
      challengeType: 'theoretical',
      slotIndex: 1,
      itemId: 'ang-2',
    });

    expect(equipped).toBe(true);
    expect(slotIds(ANGULAR, 'theoretical')).toEqual(['ang-3', 'ang-2', null]);
    expect(available('ang-2')).toBe(0);
    expect(course(ANGULAR).unlockedItems.find(i => i.id === 'ang-2')?.quantity).toBe(2);
  });

  it('rejects equipping an item without available units and keeps the state', () => {
    service.equipItem({
      courseId: ANGULAR,
      challengeType: 'theoretical',
      slotIndex: 1,
      itemId: 'ang-2',
    });
    const before = service.userAccounting.value();

    const equipped = service.equipItem({
      courseId: ANGULAR,
      challengeType: 'llm',
      slotIndex: 2,
      itemId: 'ang-2',
    });

    expect(equipped).toBe(false);
    expect(service.userAccounting.value()).toBe(before);
  });

  it('rejects an occupied slot, a duplicate in the row or an item not owned', () => {
    const before = service.userAccounting.value();
    const base = { courseId: ANGULAR, challengeType: 'practical' as const };

    expect(service.equipItem({ ...base, slotIndex: 0, itemId: 'ang-7' })).toBe(false);
    expect(service.equipItem({ ...base, slotIndex: 2, itemId: 'ang-2' })).toBe(false);
    expect(service.equipItem({ ...base, slotIndex: 2, itemId: 'node-1' })).toBe(false);
    expect(service.userAccounting.value()).toBe(before);
  });

  it('rejects an item whose type does not match the challenge type', () => {
    const before = service.userAccounting.value();

    // Libro de Signals is theoretical: it cannot go to Prácticos or LLM.
    expect(
      service.equipItem({
        courseId: ANGULAR,
        challengeType: 'practical',
        slotIndex: 2,
        itemId: 'ang-6',
      }),
    ).toBe(false);
    expect(
      service.equipItem({ courseId: ANGULAR, challengeType: 'llm', slotIndex: 2, itemId: 'ang-6' }),
    ).toBe(false);
    expect(service.userAccounting.value()).toBe(before);

    expect(
      service.equipItem({
        courseId: ANGULAR,
        challengeType: 'theoretical',
        slotIndex: 1,
        itemId: 'ang-6',
      }),
    ).toBe(true);
  });

  it('equips a general item in any challenge type', () => {
    // Cofre sorpresa is general.
    expect(
      service.equipItem({ courseId: ANGULAR, challengeType: 'llm', slotIndex: 2, itemId: 'ang-7' }),
    ).toBe(true);
    expect(slotIds(ANGULAR, 'llm')).toEqual(['ang-4', 'ang-5', 'ang-7']);
  });

  it('returns the unit to the available stock when unequipping', () => {
    service.equipItem({
      courseId: ANGULAR,
      challengeType: 'theoretical',
      slotIndex: 1,
      itemId: 'ang-2',
    });
    expect(available('ang-2')).toBe(0);

    service.unequipItem({ courseId: ANGULAR, challengeType: 'theoretical', slotIndex: 1 });
    expect(available('ang-2')).toBe(1);

    service.unequipItem({ courseId: ANGULAR, challengeType: 'practical', slotIndex: 1 });
    expect(available('ang-2')).toBe(2);
    expect(slotIds(ANGULAR, 'practical')).toEqual(['ang-1', null, null]);
  });

  it('ignores unequip on an empty slot', () => {
    expect(
      service.unequipItem({ courseId: 'course-node-api', challengeType: 'llm', slotIndex: 0 }),
    ).toBe(false);
  });
});

describe('AccountingService course XP', () => {
  const ANGULAR = 'course-angular-advanced';
  const requested: [string, string][] = [];
  const currentUser = signal<User | null>(null);

  const load = async (): Promise<AccountingService> => {
    const service = TestBed.inject(AccountingService);
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
    return service;
  };
  const xpOf = (service: AccountingService, courseId: string): number | undefined =>
    service.userAccounting.value()?.courses.find(c => c.courseId === courseId)?.totalXp;

  beforeEach(() => {
    requested.length = 0;
    currentUser.set(null);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AccountingApiService,
          useValue: { getMyAccount: unavailable, getMyItems: unavailable },
        },
        {
          provide: RoadmapProgressApiService,
          useValue: {
            getCourseXp: (courseId: string, studentId: string): Observable<number> => {
              requested.push([courseId, studentId]);
              return courseId === ANGULAR ? of(1250) : unavailable();
            },
          },
        },
        { provide: AuthService, useValue: { currentUser } },
        { provide: CourseEnrollmentsApiService, useValue: { getMyEnrollments: unavailable } },
      ],
    });
  });

  it('shows the Roadmap XP of each course and keeps the mock where Roadmap fails', async () => {
    const service = await load();

    expect(xpOf(service, ANGULAR)).toBe(1250);
    expect(xpOf(service, 'course-node-api')).toBe(
      USER_ACCOUNTING_MOCK.courses.find(c => c.courseId === 'course-node-api')?.totalXp,
    );
  });

  it('asks Roadmap with the mock user when nobody is signed in', async () => {
    await load();

    expect(requested.every(([, studentId]) => studentId === USER_ACCOUNTING_MOCK.userId)).toBe(
      true,
    );
  });

  it('asks Roadmap with the signed-in user', async () => {
    currentUser.set({
      id: 'stu-42',
      email: 'a@b.c',
      firstName: 'A',
      lastName: 'B',
      role: 'student',
    });
    await load();

    expect(requested.map(([, studentId]) => studentId)).toEqual(['stu-42', 'stu-42', 'stu-42']);
  });

  it('shows the signed-in user name instead of the mock one', async () => {
    currentUser.set({
      id: 'stu-42',
      email: 'a@b.c',
      firstName: 'Ana María',
      lastName: 'pérez',
      role: 'student',
    });
    const service = await load();

    expect(service.userAccounting.value()?.name).toBe('Ana P.');
  });

  it('keeps the mock name when the signed-in user has no first name', async () => {
    currentUser.set({
      id: 'stu-42',
      email: 'a@b.c',
      firstName: '  ',
      lastName: 'B',
      role: 'student',
    });
    const service = await load();

    expect(service.userAccounting.value()?.name).toBe(USER_ACCOUNTING_MOCK.name);
  });

  it('keeps the mock name when nobody is signed in', async () => {
    const service = await load();

    expect(service.userAccounting.value()?.name).toBe(USER_ACCOUNTING_MOCK.name);
  });
});

describe('AccountingService course list', () => {
  const enrollment = (cohortId: string, courseBaseName: string): BackendCourseEnrollment => ({
    enrollmentId: `e-${cohortId}`,
    cohortId,
    courseBaseName,
    courseBaseDescription: null,
    cohortStatus: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-31',
    enrollmentStatus: 'VALIDATED',
    enrolledDatetime: '2026-09-27T21:49:41.804Z',
  });
  const account = (courseId: string): Observable<BackendAccountState> =>
    courseId === 'c-1'
      ? of({
          availableBalance: 70,
          totalBalance: 70,
          reservedBalance: 0,
          currentLives: 2,
          maxLives: 3,
          reservedLives: 0,
          totalLivesLost: 1,
          isActive: true,
        })
      : unavailable();

  const load = async (
    getMyEnrollments: () => Observable<BackendCourseEnrollment[]>,
  ): Promise<AccountingService> => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AccountingApiService,
          useValue: { getMyAccount: account, getMyItems: unavailable },
        },
        { provide: RoadmapProgressApiService, useValue: { getCourseXp: unavailable } },
        { provide: AuthService, useValue: { currentUser: signal<User | null>(null) } },
        { provide: CourseEnrollmentsApiService, useValue: { getMyEnrollments } },
      ],
    });
    const service = TestBed.inject(AccountingService);
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
    return service;
  };

  it('lists the enrolled courses and overlays their Accounting data', async () => {
    const service = await load(() => of([enrollment('c-1', 'MSI'), enrollment('c-2', 'Java')]));
    const courses = service.userAccounting.value()?.courses ?? [];

    expect(courses.map(c => [c.courseId, c.courseName])).toEqual([
      ['c-1', 'MSI'],
      ['c-2', 'Java'],
    ]);
    expect(courses[0].coins).toBe(70);
    expect(courses[0].lives).toBe(2);
    expect(courses[1].coins).toBe(0);
  });

  it('shows no courses when the student has no enrollments', async () => {
    const service = await load(() => of([]));

    expect(service.userAccounting.value()?.courses).toEqual([]);
  });

  it('falls back to the mock courses when Course is not reachable', async () => {
    const service = await load(unavailable);

    expect(service.userAccounting.value()?.courses.map(c => c.courseId)).toEqual(
      USER_ACCOUNTING_MOCK.courses.map(c => c.courseId),
    );
  });
});
