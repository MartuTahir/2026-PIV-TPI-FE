import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { LoggerService } from '../../../core/logger/logger.service';
import { User } from '../../auth/data-access/auth.models';
import { AccountingApiService } from './accounting-http/accounting-api.service';
import { BackendAccountState } from './accounting-http/backend-accounting.dto';
import { AccountingService } from './accounting.service';
import {
  BackendCourseEnrollment,
  CourseEnrollmentsApiService,
} from './course-http/course-enrollments-api.service';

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
  const logger = { warn: vi.fn() };

  const load = async (
    getMyEnrollments: () => Observable<BackendCourseEnrollment[]>,
  ): Promise<AccountingService> => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AccountingApiService, useValue: { getMyAccount } },
        { provide: AuthService, useValue: { currentUser } },
        { provide: LoggerService, useValue: logger },
        { provide: CourseEnrollmentsApiService, useValue: { getMyEnrollments } },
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
    logger.warn.mockClear();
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
      courses: [{ courseId: 'c-1', courseName: 'MSI', coins: 70, lives: 2, maxLives: 3 }],
    });
  });

  it('leaves out a course whose account cannot be read, never inventing its balance', async () => {
    const service = await load(() => of([enrollment('c-1', 'MSI'), enrollment('c-2', 'Java')]));

    expect(service.userAccounting.value()?.courses.map(c => c.courseId)).toEqual(['c-1']);
    expect(logger.warn).toHaveBeenCalledWith('Accounting account unavailable, course left out', {
      courseId: 'c-2',
      status: 404,
    });
  });

  it('reads again when the signed in user changes', async () => {
    const getMyEnrollments = vi.fn(() => of([enrollment('c-1', 'MSI')]));
    const service = await load(getMyEnrollments);
    expect(service.userAccounting.value()?.userId).toBe('s-1');

    currentUser.set({ ...STUDENT, id: 's-2' });
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));

    expect(getMyEnrollments).toHaveBeenCalledTimes(2);
    expect(service.userAccounting.value()?.userId).toBe('s-2');
  });

  it('reads again on reload', async () => {
    const getMyEnrollments = vi.fn(() => of([enrollment('c-1', 'MSI')]));
    const service = await load(getMyEnrollments);

    service.userAccounting.reload();
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));

    expect(getMyEnrollments).toHaveBeenCalledTimes(2);
    expect(service.userAccounting.hasValue()).toBe(true);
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
