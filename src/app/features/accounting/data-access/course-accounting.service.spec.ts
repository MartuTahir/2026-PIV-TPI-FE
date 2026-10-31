import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { LoggerService } from '../../../core/logger/logger.service';
import { User } from '../../auth/data-access/auth.models';
import {
  BackendAccountState,
  BackendEquipmentRow,
  BackendInventory,
  BackendItemStatus,
} from './accounting-http/backend-accounting.dto';
import {
  CourseAccountingRef,
  CourseAccountingService,
  withEquipped,
} from './course-accounting.service';
import { BackendCourseEnrollment } from './course-http/course-enrollments-api.service';

const STUDENT: User = { id: 's-1', email: 'a@b.c', firstName: 'A', lastName: 'B', role: 'student' };

const ENROLLMENTS_URL = '/api/course/enrollments/me';
const ACCOUNT_URL = '/api/accounting/courses/c-1/accounts/me';
const ITEMS_URL = '/api/accounting/courses/c-1/accounts/me/items';
/** Roadmap resolves the level and the XP of the course against PAR-09; the front never does. */
const XP_URL = '/api/roadmap/courses/c-1/students/me/level';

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

const ACCOUNT: BackendAccountState = {
  availableBalance: 70,
  totalBalance: 70,
  reservedBalance: 0,
  currentLives: 2,
  maxLives: 3,
  reservedLives: 0,
  totalLivesLost: 1,
  isActive: true,
};

const INVENTORY: BackendInventory = {
  items: [
    {
      itemInstanceId: 'i-1',
      itemName: 'Escudo',
      itemType: 'SHIELD',
      status: 'AVAILABLE',
      createdDatetime: '2026-09-26T00:00:00Z',
    },
  ],
};

/**
 * Level as the code sees it: Roadmap sends snake_case and the case interceptor, which this spec
 * does not install, hands it over in camelCase.
 */
const XP = {
  data: {
    level: 3,
    totalXp: 1250,
    currentLevelXp: 1200,
    nextLevelXp: 2200,
    xpToNextLevel: 950,
    maxLevel: false,
  },
  success: true,
};

const NOT_FOUND = {
  status: 404,
  statusText: 'Not Found',
};

describe('CourseAccountingService', () => {
  let http: HttpTestingController;
  const currentUser = signal<User | null>(null);
  const logger = { warn: vi.fn<(message: string, data?: unknown) => void>() };

  const settle = async (): Promise<void> => {
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();
  };

  const service = (): CourseAccountingService => TestBed.inject(CourseAccountingService);

  /** Signs the student in and answers Course with the given enrollments. */
  const enrolled = async (enrollments: BackendCourseEnrollment[]): Promise<void> => {
    currentUser.set(STUDENT);
    service();
    await settle();
    http.expectOne(ENROLLMENTS_URL).flush(enrollments);
    await settle();
  };

  const openCourse = (courseId: string): CourseAccountingRef =>
    TestBed.runInInjectionContext(() => service().courseAccounting(() => courseId));

  beforeEach(() => {
    currentUser.set(null);
    logger.warn.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser } },
        { provide: LoggerService, useValue: logger },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks nothing while nobody is signed in', async () => {
    service();
    await settle();

    http.expectNone(() => true);
    expect(service().courses()).toEqual([]);
  });

  it('lists the enrolled courses, in Course order', async () => {
    await enrolled([enrollment('c-1', 'MSI'), enrollment('c-2', 'Java')]);

    expect(
      service()
        .courses()
        .map(c => [c.courseId, c.courseName]),
    ).toEqual([
      ['c-1', 'MSI'],
      ['c-2', 'Java'],
    ]);
  });

  it('exposes the Course error instead of falling back to sample courses', async () => {
    currentUser.set(STUDENT);
    service();
    await settle();
    http.expectOne(ENROLLMENTS_URL).flush(null, { status: 503, statusText: 'Unavailable' });
    await settle();

    expect(service().enrollments.error()).toBeInstanceOf(HttpErrorResponse);
    expect(service().courses()).toEqual([]);
  });

  describe('courseAccounting', () => {
    it('reports the enrollment lookup as loading while it resolves the active course', async () => {
      currentUser.set(STUDENT);
      service();
      const course = openCourse('c-1');
      await settle();

      const loadingDuringEnrollmentLookup = course.isLoading();
      const errorDuringEnrollmentLookup = course.error();
      http.expectOne(ENROLLMENTS_URL).flush([enrollment('c-1', 'MSI')]);
      await settle();
      const loadingDuringAccountingReads = course.isLoading();
      http.expectOne(ACCOUNT_URL).flush(ACCOUNT);
      http.expectOne(ITEMS_URL).flush(INVENTORY);
      http.expectOne(XP_URL).flush(XP);
      await settle();
      expect(loadingDuringEnrollmentLookup).toBe(true);
      expect(errorDuringEnrollmentLookup).toBeUndefined();
      expect(loadingDuringAccountingReads).toBe(true);
      expect(course.isLoading()).toBe(false);
    });

    it('exposes and retries a failed enrollment lookup for the active course', async () => {
      currentUser.set(STUDENT);
      service();
      const course = openCourse('c-1');
      await settle();

      http.expectOne(ENROLLMENTS_URL).flush(null, { status: 503, statusText: 'Unavailable' });
      await settle();
      const surfacedError = course.error() instanceof HttpErrorResponse;
      const stoppedLoading = !course.isLoading();

      course.reload();
      await settle();
      const retry = http.match(ENROLLMENTS_URL);
      expect(retry.length).toBe(1);
      retry[0].flush([enrollment('c-1', 'MSI')]);
      await settle();
      const account = http.match(ACCOUNT_URL);
      const items = http.match(ITEMS_URL);
      const xp = http.match(XP_URL);
      account.forEach(request => request.flush(ACCOUNT));
      items.forEach(request => request.flush(INVENTORY));
      xp.forEach(request => request.flush(XP));
      await settle();
      expect(surfacedError).toBe(true);
      expect(stoppedLoading).toBe(true);
      expect(course.value()?.courseName).toBe('MSI');
    });

    it('reports when the active course is absent from the resolved enrollment list', async () => {
      await enrolled([]);
      const course = openCourse('c-1');
      await settle();

      expect(course.noCourse()).toBe(true);
      expect(course.value()).toBeUndefined();
      expect(course.error()).toBeUndefined();
      expect(course.isLoading()).toBe(false);
      http.expectNone(() => true);
    });

    it('keeps enrollment failures separate from course accounting failures', async () => {
      currentUser.set(STUDENT);
      service();
      const course = openCourse('c-1');
      await settle();
      http.expectOne(ENROLLMENTS_URL).flush(null, { status: 503, statusText: 'Unavailable' });
      await settle();

      expect(course.error()).toBeInstanceOf(HttpErrorResponse);
      expect(course.accountingError()).toBeUndefined();
    });

    it('builds the course from Accounting and Roadmap', async () => {
      await enrolled([enrollment('c-1', 'MSI')]);
      const course = openCourse('c-1');
      await settle();

      http.expectOne(ACCOUNT_URL).flush(ACCOUNT);
      http.expectOne(ITEMS_URL).flush(INVENTORY);
      http.expectOne(XP_URL).flush(XP);
      await settle();

      expect(course.error()).toBeUndefined();
      expect(course.isLoading()).toBe(false);
      expect(course.value()?.courseName).toBe('MSI');
      expect(course.value()?.coins).toBe(70);
      expect(course.value()?.lives).toBe(2);
      expect(course.value()?.totalXp).toBe(1250);
      expect(course.value()?.unlockedItems.map(i => i.name)).toEqual(['Escudo']);
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('leaves out an item with an unknown scope and warns which scope, nothing personal', async () => {
      await enrolled([enrollment('c-1', 'MSI')]);
      const course = openCourse('c-1');
      await settle();
      const odd = { ...INVENTORY.items[0], itemInstanceId: 'i-2', itemName: 'Raro' };

      http.expectOne(ACCOUNT_URL).flush(ACCOUNT);
      http
        .expectOne(ITEMS_URL)
        .flush({ items: [...INVENTORY.items, { ...odd, applicableChallengeScope: 'EXAMS_ONLY' }] });
      http.expectOne(XP_URL).flush(XP);
      await settle();

      expect(course.value()?.unlockedItems.map(i => i.name)).toEqual(['Escudo']);
      expect(logger.warn).toHaveBeenCalledTimes(1);
      expect(logger.warn.mock.calls[0][1]).toEqual({ scopes: ['EXAMS_ONLY'] });
    });

    it('exposes the Accounting error and no course when the account is missing', async () => {
      await enrolled([enrollment('c-1', 'MSI')]);
      const course = openCourse('c-1');
      await settle();

      http.expectOne(ACCOUNT_URL).flush({ error: 'ACCOUNT_NOT_FOUND' }, NOT_FOUND);
      http.expectOne(ITEMS_URL).flush({ error: 'ACCOUNT_NOT_FOUND' }, NOT_FOUND);
      http.expectOne(XP_URL).flush(XP);
      await settle();

      expect((course.error() as HttpErrorResponse).status).toBe(404);
      expect(course.value()).toBeUndefined();
    });

    it('keeps the course when only Roadmap fails, marking the XP unavailable', async () => {
      await enrolled([enrollment('c-1', 'MSI')]);
      const course = openCourse('c-1');
      await settle();

      http.expectOne(ACCOUNT_URL).flush(ACCOUNT);
      http.expectOne(ITEMS_URL).flush(INVENTORY);
      http.expectOne(XP_URL).flush(null, { status: 503, statusText: 'Unavailable' });
      await settle();

      expect(course.error()).toBeUndefined();
      expect(course.value()?.coins).toBe(70);
      expect(course.value()?.xpUnavailable).toBe(true);
    });

    it('never mixes the new course with the previous course data while switching', async () => {
      await enrolled([enrollment('c-1', 'MSI'), enrollment('c-2', 'Java')]);
      const picked = signal('c-1');
      const course = TestBed.runInInjectionContext(() =>
        service().courseAccounting(() => picked()),
      );
      await settle();
      http.expectOne(ACCOUNT_URL).flush(ACCOUNT);
      http.expectOne(ITEMS_URL).flush(INVENTORY);
      http.expectOne(XP_URL).flush(XP);
      await settle();
      expect(course.value()?.courseName).toBe('MSI');

      picked.set('c-2');
      await settle();
      // Roadmap answers first; Accounting is still loading the new course.
      http.expectOne('/api/roadmap/courses/c-2/students/me/level').flush({
        data: {
          level: 1,
          totalXp: 10,
          currentLevelXp: 0,
          nextLevelXp: 500,
          xpToNextLevel: 490,
          maxLevel: false,
        },
        success: true,
      });
      await settle();

      expect(course.value()).toBeUndefined();

      http
        .expectOne('/api/accounting/courses/c-2/accounts/me')
        .flush({ ...ACCOUNT, availableBalance: 5 });
      http.expectOne('/api/accounting/courses/c-2/accounts/me/items').flush({ items: [] });
      await settle();
      expect(course.value()?.courseName).toBe('Java');
      expect(course.value()?.coins).toBe(5);
    });

    it('asks nothing for a course the student is not enrolled in', async () => {
      await enrolled([enrollment('c-1', 'MSI')]);
      const course = openCourse('other');
      await settle();

      http.expectNone(() => true);
      expect(course.value()).toBeUndefined();
    });

    it('asks again for every source on reload', async () => {
      await enrolled([enrollment('c-1', 'MSI')]);
      const course = openCourse('c-1');
      await settle();
      http.expectOne(ACCOUNT_URL).flush({ error: 'ACCOUNT_NOT_FOUND' }, NOT_FOUND);
      http.expectOne(ITEMS_URL).flush(INVENTORY);
      http.expectOne(XP_URL).flush(XP);
      await settle();

      course.reload();
      await settle();

      http.expectOne(ACCOUNT_URL).flush(ACCOUNT);
      http.expectOne(ITEMS_URL).flush(INVENTORY);
      http.expectOne(XP_URL).flush(XP);
      await settle();
      expect(course.value()?.coins).toBe(70);
    });

    it('rereads only the inventory after an equipment change, keeping the course', async () => {
      await enrolled([enrollment('c-1', 'MSI')]);
      const course = openCourse('c-1');
      await settle();
      http.expectOne(ACCOUNT_URL).flush(ACCOUNT);
      http.expectOne(ITEMS_URL).flush(INVENTORY);
      http.expectOne(XP_URL).flush(XP);
      await settle();

      course.reloadItems();
      await settle();

      expect(course.value()).toBeDefined();
      http.expectNone(ACCOUNT_URL);
      http.expectNone(XP_URL);
      http.expectOne(ITEMS_URL).flush(INVENTORY);
      await settle();
      expect(course.value()?.coins).toBe(70);
    });
  });
});

describe('withEquipped', () => {
  interface Unit {
    itemInstanceId: string;
    status: BackendItemStatus;
    equippedRow?: BackendEquipmentRow | null;
  }
  const unit = (
    itemInstanceId: string,
    status: BackendItemStatus,
    equippedRow?: BackendEquipmentRow | null,
  ): Unit => ({ itemInstanceId, status, ...(equippedRow !== undefined ? { equippedRow } : {}) });

  it('equips the listed instances in their row and frees the equipped ones left out', () => {
    const items = [
      unit('a', 'AVAILABLE'),
      unit('b', 'EQUIPPED', 'PRACTICAL'),
      unit('c', 'EQUIPPED', 'THEORETICAL'),
      unit('r', 'RESERVED'),
    ];

    expect(
      withEquipped(items, [
        { itemInstanceId: 'a', row: 'EXERCISES_ONLY' },
        { itemInstanceId: 'c', row: 'THEORETICAL' },
        { itemInstanceId: 'r', row: 'PRACTICAL' },
      ]),
    ).toEqual([
      unit('a', 'EQUIPPED', 'EXERCISES_ONLY'),
      unit('b', 'AVAILABLE', null),
      unit('c', 'EQUIPPED', 'THEORETICAL'),
      unit('r', 'RESERVED'),
    ]);
  });

  it('moves an equipped instance to the row Accounting answered', () => {
    const items = [unit('g', 'EQUIPPED', 'PRACTICAL')];

    expect(withEquipped(items, [{ itemInstanceId: 'g', row: 'THEORETICAL' }])).toEqual([
      unit('g', 'EQUIPPED', 'THEORETICAL'),
    ]);
  });

  it('keeps the same object when nothing changed, so nothing is drawn again', () => {
    const items = [unit('g', 'EQUIPPED', 'PRACTICAL')];

    expect(withEquipped(items, [{ itemInstanceId: 'g', row: 'PRACTICAL' }])[0]).toBe(items[0]);
  });
});
