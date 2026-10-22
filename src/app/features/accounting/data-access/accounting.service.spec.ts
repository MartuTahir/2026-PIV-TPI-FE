import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { User } from '../../auth/data-access/auth.models';
import { AccountingApiService } from './accounting-http/accounting-api.service';
import { BackendAccountState } from './accounting-http/backend-accounting.dto';
import { AccountingService } from './accounting.service';
import {
  BackendCourseEnrollment,
  CourseEnrollmentsApiService,
} from './course-http/course-enrollments-api.service';
import { RoadmapProgressApiService } from './roadmap-http/roadmap-progress-api.service';

const STUDENT: User = { id: 's-1', email: 'a@b.c', firstName: 'A', lastName: 'B', role: 'student' };

const unavailable = (): Observable<never> =>
  throwError(() => new HttpErrorResponse({ status: 503 }));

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

/** Only `c-1` has an account; any other course answers 404. */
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
    : throwError(() => new HttpErrorResponse({ status: 404 }));

describe('AccountingService', () => {
  const currentUser = signal<User | null>(null);
  const getMyAccount = vi.fn(account);

  const load = async (
    getMyEnrollments: () => Observable<BackendCourseEnrollment[]>,
  ): Promise<AccountingService> => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AccountingApiService, useValue: { getMyAccount } },
        { provide: AuthService, useValue: { currentUser } },
        { provide: CourseEnrollmentsApiService, useValue: { getMyEnrollments } },
        { provide: RoadmapProgressApiService, useValue: { getCourseXp: vi.fn(() => of(150)) } },
      ],
    });
    const service = TestBed.inject(AccountingService);
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
    return service;
  };

  beforeEach(() => {
    currentUser.set(STUDENT);
    getMyAccount.mockClear();
  });

  it('stays idle while nobody is signed in', async () => {
    currentUser.set(null);
    const getMyEnrollments = vi.fn(() => of([enrollment('c-1', 'MSI')]));
    const service = await load(getMyEnrollments);

    expect(getMyEnrollments).not.toHaveBeenCalled();
    expect(service.userAccounting.value()).toBeUndefined();
    expect(service.userAccounting.error()).toBeUndefined();
  });

  it('stays idle when the signed in user is not a student', async () => {
    currentUser.set({
      id: 'p-1',
      email: 'p@b.c',
      firstName: 'Prof',
      lastName: 'Docente',
      role: 'teacher',
    });
    const getMyEnrollments = vi.fn(() => of([enrollment('c-1', 'MSI')]));
    const service = await load(getMyEnrollments);

    expect(getMyEnrollments).not.toHaveBeenCalled();
    expect(service.userAccounting.value()).toBeUndefined();
  });

  it('reads the balance of every enrolled course', async () => {
    const service = await load(() => of([enrollment('c-1', 'MSI')]));

    expect(service.userAccounting.value()).toEqual({
      userId: 's-1',
      courses: [
        {
          courseId: 'c-1',
          courseName: 'MSI',
          coins: 70,
          lives: 2,
          maxLives: 3,
          xp: 150,
          level: 1,
          currentXp: 150,
          levelXp: 500,
        },
      ],
    });
  });

  it('leaves out a course whose account cannot be read, never inventing its balance', async () => {
    const service = await load(() => of([enrollment('c-1', 'MSI'), enrollment('c-2', 'Java')]));

    expect(service.userAccounting.value()?.courses.map(c => c.courseId)).toEqual(['c-1']);
  });

  it('shows no courses when the student has no enrollments', async () => {
    const service = await load(() => of([]));

    expect(service.userAccounting.value()?.courses).toEqual([]);
    expect(getMyAccount).not.toHaveBeenCalled();
  });

  it('fails when Course is not reachable instead of using sample courses', async () => {
    const service = await load(unavailable);

    expect(service.userAccounting.error()).toBeDefined();
    expect(service.userAccounting.hasValue()).toBe(false);
  });
});
