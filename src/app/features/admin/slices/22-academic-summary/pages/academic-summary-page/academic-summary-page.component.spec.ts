import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n, spanishSubset } from '../../../../../../core/i18n/i18n-testing';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { AcademicCourseRow } from '../../data-access/academic-summary.models';
import { AcademicSummaryService } from '../../data-access/academic-summary.service';
import { AcademicSummaryPageComponent } from './academic-summary-page.component';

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
});
