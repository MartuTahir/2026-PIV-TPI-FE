// @vitest-environment jsdom
import '@angular/compiler';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import {
  AdminCourseCatalogService,
  CourseCatalogEntry,
} from '../../../data-access/admin-course-catalog.service';
import { AdminUsersService } from '../../../data-access/admin-users.service';
import { ADMIN_ACCOUNTING_SOURCE, AdminAccountingSource } from './admin-dashboards.models';
import { AdminDashboardsService } from './admin-dashboards.service';

describe('AdminDashboardsService', () => {
  let service: AdminDashboardsService;
  let mockCourseCatalog: Partial<AdminCourseCatalogService>;
  let mockUsersService: Partial<AdminUsersService>;
  let mockAccountingSource: AdminAccountingSource;
  let catalogEntriesSignal: ReturnType<typeof signal<CourseCatalogEntry[]>>;

  beforeEach(() => {
    TestBed.resetTestingModule();

    catalogEntriesSignal = signal<CourseCatalogEntry[]>([
      { id: 'c1', name: 'Angular 1', status: 'ACTIVE', startDate: '', endDate: '' },
      { id: 'c2', name: 'Angular 2', status: 'DRAFT', startDate: '', endDate: '' },
    ]);

    mockCourseCatalog = {
      ensureLoaded: vi.fn(),
      entries: catalogEntriesSignal,
      state: signal('ready'),
    };

    mockUsersService = {
      listUsers: vi.fn().mockReturnValue(
        of([
          {
            id: 'u1',
            firstNames: 'Alice',
            lastNames: 'Doe',
            email: 'alice@test.com',
            role: 'STUDENT',
            accountStatus: 'ACTIVE',
          },
          {
            id: 'u2',
            firstNames: 'Bob',
            lastNames: 'Smith',
            email: 'bob@test.com',
            role: 'PROFESSOR',
            accountStatus: 'ACTIVE',
          },
        ]),
      ),
    };

    mockAccountingSource = {
      getAccountingData: vi.fn().mockReturnValue(
        of({
          totalCoins: 150,
          totalLives: 3,
          courseBalances: [{ courseId: 'c1', courseName: 'Angular 1', coins: 150, lives: 3 }],
        }),
      ),
    };

    TestBed.configureTestingModule({
      providers: [
        AdminDashboardsService,
        { provide: AdminCourseCatalogService, useValue: mockCourseCatalog },
        { provide: AdminUsersService, useValue: mockUsersService },
        { provide: ADMIN_ACCOUNTING_SOURCE, useValue: mockAccountingSource },
      ],
    });

    service = TestBed.inject(AdminDashboardsService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should calculate course metrics correctly', () => {
    service.getCourseMetrics().subscribe(metrics => {
      expect(metrics.totalCourses).toBe(2);
      expect(metrics.activeCourses).toBe(1);
      expect(metrics.plannedCourses).toBe(1);
      expect(metrics.statusDistribution.length).toBe(3);
    });
    TestBed.flushEffects();
  });

  it('should filter courses by date range correctly', () => {
    catalogEntriesSignal.set([
      {
        id: 'c1',
        name: 'In Range',
        status: 'ACTIVE',
        startDate: '2026-10-20',
        endDate: '2026-10-24',
      },
      {
        id: 'c2',
        name: 'Ended Past',
        status: 'ARCHIVED',
        startDate: '2026-10-01',
        endDate: '2026-10-10',
      },
      {
        id: 'c3',
        name: 'Future',
        status: 'DRAFT',
        startDate: '2026-11-01',
        endDate: '2026-11-30',
      },
      {
        id: 'c4',
        name: 'Ongoing In Range',
        status: 'ACTIVE',
        startDate: '2026-10-20',
        endDate: '',
      },
    ]);

    service.getCourseMetrics('2026-10-18', '2026-10-25').subscribe(metrics => {
      expect(metrics.totalCourses).toBe(2);
      expect(metrics.activeCourses).toBe(2);
      expect(metrics.plannedCourses).toBe(0);
      expect(metrics.finishedCourses).toBe(0);
    });
    TestBed.flushEffects();
  });

  it('should reactively update course metrics when catalog entries change (cold-start fix)', () => {
    const receivedTotals: number[] = [];
    service.getCourseMetrics().subscribe(metrics => {
      receivedTotals.push(metrics.totalCourses);
    });

    TestBed.flushEffects();
    // Initial value was 2
    expect(receivedTotals).toEqual([2]);

    // Update catalog entries asynchronously
    catalogEntriesSignal.set([
      { id: 'c1', name: 'Angular 1', status: 'ACTIVE', startDate: '', endDate: '' },
      { id: 'c2', name: 'Angular 2', status: 'DRAFT', startDate: '', endDate: '' },
      { id: 'c3', name: 'Angular 3', status: 'ARCHIVED', startDate: '', endDate: '' },
    ]);

    TestBed.flushEffects();
    expect(receivedTotals).toEqual([2, 3]);
  });

  it('should calculate user metrics correctly', () => {
    service.getUserMetrics().subscribe(metrics => {
      expect(metrics.totalUsers).toBe(2);
      expect(metrics.activeUsers).toBe(2);
      expect(metrics.roleDistribution.length).toBe(2);
    });
  });

  it('should filter user metrics by createdAt date range', () => {
    mockUsersService.listUsers = vi.fn().mockReturnValue(
      of([
        {
          id: 'u1',
          firstNames: 'Alice',
          lastNames: 'Doe',
          email: 'alice@test.com',
          role: 'STUDENT',
          accountStatus: 'ACTIVE',
          createdAt: '2026-10-20T10:00:00Z',
        },
        {
          id: 'u2',
          firstNames: 'Bob',
          lastNames: 'Smith',
          email: 'bob@test.com',
          role: 'PROFESSOR',
          accountStatus: 'ACTIVE',
          createdAt: '2026-10-05T10:00:00Z',
        },
        {
          id: 'u3',
          firstNames: 'Charlie',
          lastNames: 'Brown',
          email: 'charlie@test.com',
          role: 'ADMIN',
          accountStatus: 'ACTIVE',
          createdAt: '2026-11-05T10:00:00Z',
        },
      ]),
    );

    service.getUserMetrics('2026-10-18', '2026-10-25').subscribe(metrics => {
      expect(metrics.totalUsers).toBe(1);
      expect(metrics.activeUsers).toBe(1);
      expect(metrics.roleDistribution).toEqual([{ label: 'STUDENT', value: 1 }]);
    });
  });

  it('should propagate errors from listUsers rather than silently swallowing them', () => {
    mockUsersService.listUsers = vi
      .fn()
      .mockReturnValue(throwError(() => new Error('Server error')));
    let errorCaught = false;

    service.getUserMetrics().subscribe({
      next: () => {
        throw new Error('Should not succeed');
      },
      error: (err: unknown) => {
        errorCaught = true;
        expect((err as Error).message).toBe('Server error');
      },
    });

    expect(errorCaught).toBe(true);
  });

  it('should calculate accounting metrics from decoupled admin accounting source and pass date range', () => {
    service.getAccountingMetrics('2026-10-18', '2026-10-25').subscribe(metrics => {
      expect(metrics.totalCoins).toBe(150);
      expect(metrics.totalLives).toBe(3);
      expect(metrics.courseBalances.length).toBe(1);
    });
    expect(mockAccountingSource.getAccountingData).toHaveBeenCalledWith('2026-10-18', '2026-10-25');
    expect(service.hasAccountingSource).toBe(true);
  });

  it('has no accounting source by default, so it offers no made-up zeros', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        AdminDashboardsService,
        { provide: AdminCourseCatalogService, useValue: mockCourseCatalog },
        { provide: AdminUsersService, useValue: mockUsersService },
      ],
    });
    const withoutSource = TestBed.inject(AdminDashboardsService);
    const emitted: unknown[] = [];

    withoutSource.getAccountingMetrics().subscribe(metrics => emitted.push(metrics));

    expect(withoutSource.hasAccountingSource).toBe(false);
    expect(emitted).toEqual([]);
  });
});
