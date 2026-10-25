import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { AdminDashboardsPageComponent } from './admin-dashboards-page.component';
import { AdminDashboardsService } from '../../data-access/admin-dashboards.service';
import {
  AccountingMetricsData,
  CourseMetricsData,
  UserMetricsData,
} from '../../data-access/admin-dashboards.models';

describe('AdminDashboardsPageComponent', () => {
  let component: AdminDashboardsPageComponent;
  let fixture: ComponentFixture<AdminDashboardsPageComponent>;

  const fakeDashboardsService = {
    getCourseMetrics: (): Observable<CourseMetricsData> =>
      of<CourseMetricsData>({
        totalCourses: 5,
        activeCourses: 3,
        plannedCourses: 1,
        finishedCourses: 1,
        statusDistribution: [
          { label: 'Activos', value: 3 },
          { label: 'Planificados', value: 1 },
          { label: 'Finalizados', value: 1 },
        ],
      }),
    getUserMetrics: (): Observable<UserMetricsData> =>
      of<UserMetricsData>({
        totalUsers: 10,
        activeUsers: 8,
        roleDistribution: [{ label: 'STUDENT', value: 7 }],
        statusDistribution: [{ label: 'ACTIVE', value: 8 }],
      }),
    getAccountingMetrics: (): Observable<AccountingMetricsData> =>
      of<AccountingMetricsData>({
        totalCoins: 500,
        totalLives: 15,
        courseBalances: [{ courseId: 'c1', courseName: 'Curso 1', coins: 200, lives: 5 }],
      }),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminDashboardsPageComponent],
      providers: [
        provideFakeI18n(),
        { provide: AdminDashboardsService, useValue: fakeDashboardsService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminDashboardsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and display title', (): void => {
    expect(component).toBeTruthy();
    expect(component.selectedTab()).toBe('courses');
  });

  it('should switch tabs', (): void => {
    component.onTabSelected('users');
    expect(component.selectedTab()).toBe('users');

    component.onTabSelected('accounting');
    expect(component.selectedTab()).toBe('accounting');
  });
});
