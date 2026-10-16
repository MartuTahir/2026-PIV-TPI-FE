import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AuthService } from '../../../core/auth/auth.service';
import { User } from '../../auth/data-access/auth.models';
import {
  BackendAccountState,
  BackendInventory,
  BackendItemStatus,
} from './accounting-http/backend-accounting.dto';
import {
  CourseAccountingRef,
  CourseAccountingService,
  EquipSummaryRef,
  withEquipped,
} from './course-accounting.service';
import { BackendCourseEnrollment } from './course-http/course-enrollments-api.service';

const STUDENT: User = { id: 's-1', email: 'a@b.c', firstName: 'A', lastName: 'B', role: 'student' };

const ENROLLMENTS_URL = '/api/course/enrollments/me';
const ACCOUNT_URL = '/api/accounting/courses/c-1/accounts/me';
const ITEMS_URL = '/api/accounting/courses/c-1/accounts/me/items';
const XP_URL = '/api/roadmap/courses/c-1/students/s-1/progress';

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

const XP = { data: { studentId: 's-1', courseId: 'c-1', xpTotal: 1250 }, success: true };

const NOT_FOUND = {
  status: 404,
  statusText: 'Not Found',
};

describe('CourseAccountingService', () => {
  let http: HttpTestingController;
  const currentUser = signal<User | null>(null);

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
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser } },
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
      http
        .expectOne('/api/roadmap/courses/c-2/students/s-1/progress')
        .flush({ data: { studentId: 's-1', courseId: 'c-2', xpTotal: 10 }, success: true });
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

  describe('equipSummary', () => {
    const SUMMARY_URL = '/api/accounting/courses/c-1/accounts/s-1/equip-summary';

    const openSummary = async (courseId: string | undefined): Promise<EquipSummaryRef> => {
      await enrolled([enrollment('c-1', 'MSI')]);
      const summary = TestBed.runInInjectionContext(() => service().equipSummary(() => courseId));
      await settle();
      return summary;
    };

    it('asks equip-summary with the own id and keeps the equipped and reserved items', async () => {
      const summary = await openSummary('c-1');

      http.expectOne(SUMMARY_URL).flush({
        currentLives: 3,
        reservedLives: 1,
        items: [
          { ...INVENTORY.items[0], status: 'EQUIPPED' },
          { ...INVENTORY.items[0], itemInstanceId: 'i-2', status: 'RESERVED' },
          { ...INVENTORY.items[0], itemInstanceId: 'i-3', status: 'AVAILABLE' },
        ],
      });
      await settle();

      expect(summary.value()?.currentLives).toBe(3);
      expect(summary.value()?.reservedLives).toBe(1);
      expect(summary.value()?.equipped.flatMap(i => i.instanceIds)).toEqual(['i-1']);
      expect(summary.value()?.reserved.flatMap(i => i.instanceIds)).toEqual(['i-2']);
    });

    it('asks nothing while no course is picked', async () => {
      const summary = await openSummary(undefined);

      http.expectNone(r => r.url.includes('equip-summary'));
      expect(summary.value()).toBeUndefined();
    });

    it('asks nothing for a course the student is not enrolled in', async () => {
      const summary = await openSummary('c-9');

      http.expectNone(r => r.url.includes('equip-summary'));
      expect(summary.value()).toBeUndefined();
    });

    it('exposes the failure and asks again on reload', async () => {
      const summary = await openSummary('c-1');
      http.expectOne(SUMMARY_URL).flush(null, { status: 503, statusText: 'Unavailable' });
      await settle();
      expect(summary.error()).toBeInstanceOf(HttpErrorResponse);

      summary.reload();
      await settle();
      http.expectOne(SUMMARY_URL).flush({ currentLives: 3, reservedLives: 0, items: [] });
      await settle();
      expect(summary.error()).toBeUndefined();
      expect(summary.value()?.currentLives).toBe(3);
    });
  });

  describe('pendingPurchases', () => {
    const HOLDS_URL = '/api/accounting/courses/c-1/accounts/me/coin-holds';

    it('reads the own PENDING coin holds of the course', async () => {
      currentUser.set(STUDENT);
      const purchases = TestBed.runInInjectionContext(() =>
        service().pendingPurchases(() => 'c-1'),
      );
      await settle();
      http.expectOne(ENROLLMENTS_URL).flush([]);

      http.expectOne(HOLDS_URL).flush({
        activeHolds: [
          {
            holdId: 'h-1',
            orderId: 'o-1',
            orderType: 'DIRECT_PURCHASE',
            amount: 50,
            expiresAt: '2026-10-12T15:30:00Z',
          },
        ],
      });
      await settle();

      expect(purchases.value()?.map(p => [p.holdId, p.amount])).toEqual([['h-1', 50]]);
    });

    it('asks nothing while nobody is signed in or no course is picked', async () => {
      const purchases = TestBed.runInInjectionContext(() =>
        service().pendingPurchases(() => 'c-1'),
      );
      await settle();

      http.expectNone(r => r.url.includes('coin-holds'));
      expect(purchases.value()).toBeUndefined();
    });
  });
});

describe('withEquipped', () => {
  const unit = (
    itemInstanceId: string,
    status: BackendItemStatus,
  ): { itemInstanceId: string; status: BackendItemStatus } => ({ itemInstanceId, status });

  it('equips the listed instances and frees the equipped ones left out', () => {
    const items = [
      unit('a', 'AVAILABLE'),
      unit('b', 'EQUIPPED'),
      unit('c', 'EQUIPPED'),
      unit('r', 'RESERVED'),
    ];

    expect(withEquipped(items, ['a', 'c', 'r'])).toEqual([
      unit('a', 'EQUIPPED'),
      unit('b', 'AVAILABLE'),
      unit('c', 'EQUIPPED'),
      unit('r', 'RESERVED'),
    ]);
  });
});
