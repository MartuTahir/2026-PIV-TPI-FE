import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../../../core/config/system-settings/system-settings.testing';
import { provideFakeI18n, spanishSubset } from '../../../../../../core/i18n/i18n-testing';
import { DEFAULT_PAGE_SIZE_STORAGE_KEY } from '../../../../../../core/utils/persisted-page-size.util';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { AcademicCourseRow } from '../../data-access/academic-summary.models';
import { AcademicSummaryService } from '../../data-access/academic-summary.service';
import {
  ACADEMIC_SUMMARY_PAGE_SIZE_KEY,
  ACADEMIC_SUMMARY_POLL_INTERVAL_MS,
  AcademicSummaryPageComponent,
} from './academic-summary-page.component';

describe('AcademicSummaryPageComponent', () => {
  let fixture: ComponentFixture<AcademicSummaryPageComponent>;
  let component: AcademicSummaryPageComponent;

  const mockCourses: AcademicCourseRow[] = [
    {
      courseId: 'c-101',
      courseName: 'Laboratorio de Computación IV',
      activeStudents: 30,
      approvalRate: 90,
      failureRate: 10,
      promotionRate: 70,
      dropoutRate: 2,
      lateSubmissions: 3,
    },
    {
      courseId: 'c-102',
      courseName: 'Programación IV',
      activeStudents: 25,
      approvalRate: 80,
      failureRate: 20,
      promotionRate: 60,
      dropoutRate: 5,
      lateSubmissions: 4,
    },
  ];

  let serviceMock: {
    overview: ReturnType<typeof signal>;
    report: ReturnType<typeof signal>;
    courses: ReturnType<typeof signal>;
    isLoading: ReturnType<typeof signal>;
    error: ReturnType<typeof signal>;
    load: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    localStorage.clear();
    serviceMock = {
      overview: signal({
        generatedAt: '2026-11-01T20:00:00Z',
        approvalRate: { status: 'AVAILABLE', pct: 85, resolvedChallenges: 55 },
        riskDistribution: {
          status: 'AVAILABLE',
          enrollments: 55,
          levels: { RED: 5, YELLOW: 15, GREEN: 35 },
        },
      }),
      report: signal(null),
      courses: signal(mockCourses),
      isLoading: signal(false),
      error: signal(null),
      load: vi.fn().mockReturnValue(of(true)),
    };

    await TestBed.configureTestingModule({
      imports: [AcademicSummaryPageComponent],
      providers: [
        provideFakeI18n(spanishSubset('admin')),
        provideSystemSettingsTesting({ timeZone: 'America/Argentina/Buenos_Aires' }),
        {
          provide: AdminCourseCatalogService,
          useValue: { entries: signal([]), ensureLoaded: vi.fn() },
        },
        {
          provide: Router,
          useValue: { url: '/admin/reports/academic-summary', navigateByUrl: vi.fn() },
        },
      ],
    })
      .overrideComponent(AcademicSummaryPageComponent, {
        set: {
          providers: [{ provide: AcademicSummaryService, useValue: serviceMock }],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(AcademicSummaryPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders title, KPIs, and courses', () => {
    const host = fixture.nativeElement as HTMLElement;
    const title = host.querySelector('#academic-summary-title');
    expect(title?.textContent).toContain('Resumen académico');
    expect(host.querySelector('app-help-hint')).not.toBeNull();
    expect(host.querySelector('.privacy-banner')).toBeNull();
    expect(host.querySelector('.pager-row')).not.toBeNull();

    const cards = host.querySelectorAll('app-academic-course-card');
    expect(cards.length).toBe(2);
  });

  it('shows the generation time in the system time zone and pattern (24h by default)', () => {
    expect(component.generatedAt()).toBe('01/11/2026 17:00');
  });

  it('switches between cards and table view modes', () => {
    const host = fixture.nativeElement as HTMLElement;
    component.viewMode.set('list');
    fixture.detectChanges();

    const table = host.querySelector('app-academic-courses-table');
    expect(table).toBeTruthy();
    expect(host.querySelector('app-academic-course-card')).toBeNull();
  });

  it('filters courses by search query', () => {
    component.searchQuery.set('Laboratorio');
    fixture.detectChanges();

    expect(component.filteredCourses().length).toBe(1);
    expect(component.filteredCourses()[0].courseId).toBe('c-101');
  });

  it('filters courses by selectedCourseId from course picker', () => {
    component.selectedCourseId.set('c-102');
    fixture.detectChanges();

    expect(component.filteredCourses().length).toBe(1);
    expect(component.filteredCourses()[0].courseId).toBe('c-102');
  });

  it('opens detail drawer when openDetail is called', () => {
    const internal = component as unknown as { openDetail: (c: AcademicCourseRow) => void };
    internal.openDetail(mockCourses[0]);
    expect(component.drawerOpen()).toBe(true);
    expect(component.selectedCourse()).toEqual(mockCourses[0]);
  });

  it('paginates across more than 100 courses and reflects totalElements in pagination', () => {
    const largeList: AcademicCourseRow[] = Array.from({ length: 125 }, (_, i) => ({
      courseId: `c-${i}`,
      courseName: `Curso ${String(i).padStart(3, '0')}`,
      activeStudents: 10 + (i % 20),
      approvalRate: 70 + (i % 30),
      failureRate: 10,
      promotionRate: 60,
      dropoutRate: 2,
      lateSubmissions: 1,
    }));

    serviceMock.courses.set(largeList);
    component.pageSize.set(10);
    component.page.set(0);
    fixture.detectChanges();

    expect(component.filteredCourses().length).toBe(125);
    expect(component.paginatedCourses().length).toBe(10);
    expect(component.paginatedCourses()[0].courseName).toBe('Curso 000');

    component.page.set(1);
    fixture.detectChanges();
    expect(component.paginatedCourses().length).toBe(10);
    expect(component.paginatedCourses()[0].courseName).toBe('Curso 010');

    component.page.set(12);
    fixture.detectChanges();
    expect(component.paginatedCourses().length).toBe(5);
    expect(component.paginatedCourses()[0].courseName).toBe('Curso 120');
  });

  it('cancels previous in-flight request when dates change quickly', () => {
    let firstUnsubscribed = false;
    const first$ = new Observable<boolean>((): (() => void) => {
      return (): void => {
        firstUnsubscribed = true;
      };
    });
    const second$ = of(true);

    serviceMock.load.mockReturnValueOnce(first$).mockReturnValueOnce(second$);

    const internal = component as unknown as { onDateChange: () => void };
    internal.onDateChange();
    expect(firstUnsubscribed).toBe(false);

    internal.onDateChange();
    expect(firstUnsubscribed).toBe(true);
  });

  it('sets up pollEvery with 30s interval and skips reload when service is busy', () => {
    vi.useFakeTimers();
    try {
      const internal = component as unknown as { setupPolling: () => () => void };
      const stop = internal.setupPolling();
      const callsBefore = serviceMock.load.mock.calls.length;

      // When busy, tick should skip reload
      serviceMock.isLoading.set(true);
      vi.advanceTimersByTime(ACADEMIC_SUMMARY_POLL_INTERVAL_MS);
      expect(serviceMock.load.mock.calls.length).toBe(callsBefore);

      // When idle, tick should trigger reload
      serviceMock.isLoading.set(false);
      vi.advanceTimersByTime(ACADEMIC_SUMMARY_POLL_INTERVAL_MS);
      expect(serviceMock.load.mock.calls.length).toBe(callsBefore + 1);

      stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('skips polling reload when period error exists', () => {
    vi.useFakeTimers();
    try {
      // Invert dates to trigger validation error (from > to)
      component.fromDate.set('2026-11-10');
      component.toDate.set('2026-11-01');
      fixture.detectChanges();
      expect(component.periodError()).not.toBeNull();

      const internal = component as unknown as { setupPolling: () => () => void };
      const stop = internal.setupPolling();
      const callsBefore = serviceMock.load.mock.calls.length;
      vi.advanceTimersByTime(ACADEMIC_SUMMARY_POLL_INTERVAL_MS);
      expect(serviceMock.load.mock.calls.length).toBe(callsBefore);

      stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('cleans up in-flight request and stops polling on component destroy', () => {
    let loadUnsubscribed = false;
    const pending$ = new Observable<boolean>((): (() => void) => {
      return (): void => {
        loadUnsubscribed = true;
      };
    });
    serviceMock.load.mockReturnValue(pending$);

    const internal = component as unknown as { refresh: () => void };
    internal.refresh();
    expect(loadUnsubscribed).toBe(false);

    fixture.destroy();
    expect(loadUnsubscribed).toBe(true);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('persists page size locally when changed', () => {
    (component as unknown as { setPageSize: (size: number) => void }).setPageSize(20);
    expect(component.pageSize()).toBe(20);
    expect(localStorage.getItem(ACADEMIC_SUMMARY_PAGE_SIZE_KEY)).toBe('20');
  });

  it('initializes page size from global preference', () => {
    localStorage.setItem(DEFAULT_PAGE_SIZE_STORAGE_KEY, '50');
    const localFixture = TestBed.createComponent(AcademicSummaryPageComponent);
    expect(localFixture.componentInstance.pageSize()).toBe(50);
    expect(localFixture.componentInstance.pageSizeOptions).toContain(50);
  });
});
