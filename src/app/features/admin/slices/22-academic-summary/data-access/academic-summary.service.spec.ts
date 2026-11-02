import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NEVER, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../../core/http';
import { CourseLookupService } from '../../../data-access/course-lookup.service';
import { ReportRunResponse } from '../../../data-access/reports.models';
import {
  PLATFORM_OVERVIEW_ENDPOINT,
  PlatformOverview,
  REPORT_RUN_ENDPOINT,
} from './academic-summary.models';
import { AcademicSummaryService } from './academic-summary.service';

describe('AcademicSummaryService', () => {
  let service: AcademicSummaryService;
  let httpGenericServiceMock: {
    get: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
  };
  let courseLookupMock: {
    request: ReturnType<typeof vi.fn>;
    names: ReturnType<typeof signal<Map<string, string>>>;
    label: ReturnType<typeof vi.fn>;
  };

  const mockOverview: PlatformOverview = {
    generatedAt: '2026-11-01T20:00:00Z',
    approvalRate: {
      status: 'AVAILABLE',
      pct: 85,
      resolvedChallenges: 120,
    },
    riskDistribution: {
      status: 'AVAILABLE',
      enrollments: 150,
      levels: { RED: 10, YELLOW: 40, GREEN: 100 },
    },
  };

  const mockReport: ReportRunResponse = {
    metrics: ['ACTIVE_STUDENTS', 'APPROVAL_RATE'],
    groupBy: ['COURSE'],
    rows: [
      {
        dimensions: { COURSE: 'uuid-course-1' },
        values: { ACTIVE_STUDENTS: 30, APPROVAL_RATE: 92 },
      },
    ],
    unavailableMetrics: [],
    page: 0,
    size: 100,
    totalElements: 1,
    freshness: null,
  };

  beforeEach(() => {
    httpGenericServiceMock = {
      get: vi.fn().mockReturnValue(of(mockOverview)),
      post: vi.fn().mockReturnValue(of(mockReport)),
    };

    const namesMap = new Map<string, string>([['uuid-course-1', 'Laboratorio IV']]);
    courseLookupMock = {
      request: vi.fn(),
      names: signal(namesMap),
      label: vi.fn().mockReturnValue('Laboratorio IV'),
    };

    TestBed.configureTestingModule({
      providers: [
        AcademicSummaryService,
        { provide: HttpGenericService, useValue: httpGenericServiceMock },
        { provide: CourseLookupService, useValue: courseLookupMock },
      ],
    });

    service = TestBed.inject(AcademicSummaryService);
  });

  it('fetches platform overview from the correct endpoint', () => {
    service.fetchOverview().subscribe(res => {
      expect(res).toEqual(mockOverview);
    });

    expect(httpGenericServiceMock.get).toHaveBeenCalledWith(
      PLATFORM_OVERVIEW_ENDPOINT,
      expect.objectContaining({ context: expect.anything() as unknown }) as unknown,
    );
  });

  it('runs the report with course grouping and requested metrics', () => {
    service.fetchReport('2026-10-01', '2026-10-31').subscribe(res => {
      expect(res).toEqual(mockReport);
    });

    expect(httpGenericServiceMock.post).toHaveBeenCalledWith(
      REPORT_RUN_ENDPOINT,
      expect.objectContaining({
        config: expect.objectContaining({
          courseId: null,
          groupBy: ['COURSE'],
          from: '2026-10-01',
          to: '2026-10-31',
        }) as unknown,
      }) as unknown,
      expect.objectContaining({ context: expect.anything() as unknown }) as unknown,
    );
  });

  it('fetches all pages and concatenates rows when totalElements exceeds 100', () => {
    const page0Rows = Array.from({ length: 100 }, (_, i) => ({
      dimensions: { COURSE: `uuid-course-${i}` },
      values: { ACTIVE_STUDENTS: 20, APPROVAL_RATE: 80 },
    }));
    const page1Rows = Array.from({ length: 50 }, (_, i) => ({
      dimensions: { COURSE: `uuid-course-${100 + i}` },
      values: { ACTIVE_STUDENTS: 25, APPROVAL_RATE: 85 },
    }));

    httpGenericServiceMock.post.mockImplementation((_url, body: { page: number }) => {
      if (body.page === 0) {
        return of({
          ...mockReport,
          page: 0,
          totalElements: 150,
          rows: page0Rows,
        });
      }
      if (body.page === 1) {
        return of({
          ...mockReport,
          page: 1,
          totalElements: 150,
          rows: page1Rows,
        });
      }
      return of(null);
    });

    service.fetchReport('2026-10-01', '2026-10-31').subscribe(res => {
      expect(res).not.toBeNull();
      expect(res?.rows.length).toBe(150);
      expect(res?.rows[0].dimensions.COURSE).toBe('uuid-course-0');
      expect(res?.rows[149].dimensions.COURSE).toBe('uuid-course-149');
    });

    expect(httpGenericServiceMock.post).toHaveBeenCalledTimes(2);
  });

  it('load populates signals and asks courseLookup for course names', () => {
    service.load('2026-10-01', '2026-10-31').subscribe(success => {
      expect(success).toBe(true);
      expect(service.overview()).toEqual(mockOverview);
      expect(service.report()).toEqual(mockReport);
      expect(service.courses().length).toBe(1);
      expect(service.courses()[0].courseName).toBe('Laboratorio IV');
      expect(courseLookupMock.request).toHaveBeenCalledWith(['uuid-course-1']);
    });
  });

  it('toggles isLoading signal to true while request is in flight and false on completion', () => {
    expect(service.isLoading()).toBe(false);
    let capturedLoadingDuringFlight = false;

    httpGenericServiceMock.get.mockImplementation(() => {
      capturedLoadingDuringFlight = service.isLoading();
      return of(mockOverview);
    });

    service.load('2026-10-01', '2026-10-31').subscribe();

    expect(capturedLoadingDuringFlight).toBe(true);
    expect(service.isLoading()).toBe(false);
  });

  it('resets isLoading signal to false when in-flight load is unsubscribed', () => {
    httpGenericServiceMock.get.mockReturnValue(NEVER);
    const sub = service.load('2026-10-01', '2026-10-31').subscribe();

    expect(service.isLoading()).toBe(true);
    sub.unsubscribe();
    expect(service.isLoading()).toBe(false);
  });

  it('handles errors gracefully without breaking', () => {
    httpGenericServiceMock.get.mockReturnValue(
      throwError(() => new Error('Overview network fail')),
    );
    httpGenericServiceMock.post.mockReturnValue(throwError(() => new Error('Report network fail')));

    service.load('2026-10-01', '2026-10-31').subscribe(success => {
      expect(success).toBe(false);
      expect(service.error()).toBe('LOAD_FAILED');
    });
    expect(service.isLoading()).toBe(false);
  });
});
