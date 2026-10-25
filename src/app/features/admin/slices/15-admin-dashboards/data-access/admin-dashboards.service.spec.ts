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

  it('should calculate accounting metrics from decoupled admin accounting source', () => {
    service.getAccountingMetrics().subscribe(metrics => {
      expect(metrics.totalCoins).toBe(150);
      expect(metrics.totalLives).toBe(3);
      expect(metrics.courseBalances.length).toBe(1);
    });
    expect(mockAccountingSource.getAccountingData).toHaveBeenCalled();
  });
});
