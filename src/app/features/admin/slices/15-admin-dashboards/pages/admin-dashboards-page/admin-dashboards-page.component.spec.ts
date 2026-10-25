import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSwitchableI18n } from '../../../../../../core/i18n/i18n-testing';
import { I18nPort } from '../../../../../../core/i18n/i18n.port';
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
  let i18n: I18nPort;

  const fakeDashboardsService = {
    getCourseMetrics: (): Observable<CourseMetricsData> =>
      of<CourseMetricsData>({
        totalCourses: 5,
        activeCourses: 3,
        plannedCourses: 1,
        finishedCourses: 1,
        statusDistribution: [
          { label: 'ACTIVE', value: 3 },
          { label: 'DRAFT', value: 1 },
          { label: 'ARCHIVED', value: 1 },
        ],
      }),
    getUserMetrics: (): Observable<UserMetricsData> =>
      of<UserMetricsData>({
        totalUsers: 17,
        activeUsers: 8,
        roleDistribution: [{ label: 'STUDENT', value: 7 }],
        statusDistribution: [
          { label: 'ACTIVE', value: 8 },
          { label: 'PENDING_COURSE', value: 5 },
          { label: 'PENDING_EMAIL', value: 4 },
        ],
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
        provideSwitchableI18n(),
        { provide: AdminDashboardsService, useValue: fakeDashboardsService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminDashboardsPageComponent);
    component = fixture.componentInstance;
    i18n = TestBed.inject(I18nPort);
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

  it('translates user status and role enums in the active language', async (): Promise<void> => {
    // Starts in Spanish
    expect(component.userStatusChartPoints()).toEqual([
      { label: 'Activo', value: 8 },
      { label: 'Pendiente de curso', value: 5 },
      { label: 'Pendiente de email', value: 4 },
    ]);
    expect(component.userRoleChartPoints()).toEqual([{ label: 'Estudiante', value: 7 }]);

    // Switch to English
    await i18n.setLang('en');
    fixture.detectChanges();

    expect(component.userStatusChartPoints()).toEqual([
      { label: 'Active', value: 8 },
      { label: 'Pending course', value: 5 },
      { label: 'Pending email', value: 4 },
    ]);
    expect(component.userRoleChartPoints()).toEqual([{ label: 'Student', value: 7 }]);
  });

  it('translates course status enums in the active language', async (): Promise<void> => {
    // Starts in Spanish
    expect(component.courseChartPoints()).toEqual([
      { label: 'Activo', value: 3 },
      { label: 'Planificado', value: 1 },
      { label: 'Finalizado', value: 1 },
    ]);

    // Switch to English
    await i18n.setLang('en');
    fixture.detectChanges();

    expect(component.courseChartPoints()).toEqual([
      { label: 'Active', value: 3 },
      { label: 'Planned', value: 1 },
      { label: 'Finished', value: 1 },
    ]);
  });
});
