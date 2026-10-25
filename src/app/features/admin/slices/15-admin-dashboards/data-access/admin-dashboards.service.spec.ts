import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminCourseCatalogService } from '../../../data-access/admin-course-catalog.service';
import { AdminUsersService } from '../../../data-access/admin-users.service';
import { AccountingService } from '../../../../accounting/data-access/accounting.service';
import { AdminDashboardsService } from './admin-dashboards.service';

describe('AdminDashboardsService', () => {
  let service: AdminDashboardsService;
  let mockCourseCatalog: Partial<AdminCourseCatalogService>;
  let mockUsersService: Partial<AdminUsersService>;
  let mockAccountingService: Partial<AccountingService>;

  beforeEach(() => {
    mockCourseCatalog = {
      ensureLoaded: vi.fn(),
      entries: signal([
        { id: 'c1', name: 'Angular 1', status: 'ACTIVE', startDate: '', endDate: '' },
        { id: 'c2', name: 'Angular 2', status: 'DRAFT', startDate: '', endDate: '' },
      ]),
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

    mockAccountingService = {
      userAccounting: {
        value: vi.fn().mockReturnValue({
          userId: 'u1',
          courses: [{ courseId: 'c1', courseName: 'Angular 1', coins: 150, lives: 3, maxLives: 5 }],
        }),
      } as unknown as AccountingService['userAccounting'],
    };

    TestBed.configureTestingModule({
      providers: [
        AdminDashboardsService,
        { provide: AdminCourseCatalogService, useValue: mockCourseCatalog },
        { provide: AdminUsersService, useValue: mockUsersService },
        { provide: AccountingService, useValue: mockAccountingService },
      ],
    });

    service = TestBed.inject(AdminDashboardsService);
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
  });

  it('should calculate user metrics correctly', () => {
    service.getUserMetrics().subscribe(metrics => {
      expect(metrics.totalUsers).toBe(2);
      expect(metrics.activeUsers).toBe(2);
      expect(metrics.roleDistribution.length).toBe(2);
    });
  });

  it('should calculate accounting metrics correctly', () => {
    service.getAccountingMetrics().subscribe(metrics => {
      expect(metrics.totalCoins).toBe(150);
      expect(metrics.totalLives).toBe(3);
      expect(metrics.courseBalances.length).toBe(1);
    });
  });
});
