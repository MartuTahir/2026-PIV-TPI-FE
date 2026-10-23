import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';

import { CsatKpi } from './csat-kpi.models';
import {
  KpiDashboardService,
  KPI_ENDPOINT,
  KPI_EXPORT_EXTENSIONS,
  PLATFORM_KPIS_EXPORT_ENDPOINT,
  courseKpisExportEndpoint,
  kpiExportFileName,
} from './kpi-dashboard.service';
import { REPORT_EXPORT_FORMATS } from '../../07-admin-dashboard-shell/services/report-export.models';

const CONSOLIDATED: CsatKpi = {
  courseId: 'ALL',
  distribution: { '1': 12, '2': 18, '3': 40, '4': 80, '5': 150 },
  responses: 300,
  abstentions: 15,
  satisfiedPct: 76.7,
  detractorPct: 10,
  insufficientSample: false,
  availableAfterCourseClose: false,
};

const COURSE_KPI: CsatKpi = {
  courseId: 'C-101',
  distribution: { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5 },
  responses: 15,
  abstentions: 1,
  satisfiedPct: 60,
  detractorPct: 20,
  insufficientSample: false,
  availableAfterCourseClose: false,
};

class HttpGenericServiceStub {
  readonly value = signal<CsatKpi[] | undefined>(undefined);
  capturedRequestFn?: () => string;
  getBlobMock = vi.fn();

  resource<T>(urlOrRequestFn: () => string): HttpResourceRef<T | undefined> {
    this.capturedRequestFn = urlOrRequestFn;
    return {
      value: this.value as unknown as ReturnType<typeof signal<T | undefined>>,
      isLoading: signal(false),
      error: signal<unknown>(undefined),
      reload: () => true,
    } as unknown as HttpResourceRef<T | undefined>;
  }

  getBlob(endpoint: string, options?: unknown): Observable<Blob> {
    return this.getBlobMock(endpoint, options) as Observable<Blob>;
  }
}

describe('KpiDashboardService', () => {
  let httpService: HttpGenericServiceStub;
  let service: KpiDashboardService;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(KpiDashboardService);
  });

  it('queries the platform KPIs through HttpGenericService, without the global toast', () => {
    // Both screens that read the KPIs tell a failure themselves (ERR-097).
    const request = httpService.capturedRequestFn?.() as unknown as {
      url: string;
      context: HttpContext;
    };
    expect(request.url).toBe(KPI_ENDPOINT);
    expect(request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(KPI_ENDPOINT).toBe('/backoffice/reports/platform');
  });

  it('exposes no KPI while the platform view is empty', () => {
    expect(service.kpi()).toBeNull();
  });

  it('exposes the consolidated platform KPI with a null course id', () => {
    httpService.value.set([CONSOLIDATED, COURSE_KPI]);

    expect(service.kpi()?.courseId).toBeNull();
    expect(service.kpi()?.responses).toBe(CONSOLIDATED.responses);
  });

  it('exposes no course KPI while the platform view is empty', () => {
    expect(service.courseKpis()).toEqual([]);
  });

  it('exposes one KPI per course, without the consolidated platform entry', () => {
    httpService.value.set([CONSOLIDATED, COURSE_KPI, { ...COURSE_KPI, courseId: 'C-102' }]);

    expect(service.courseKpis().map(entry => entry.courseId)).toEqual(['C-101', 'C-102']);
  });

  it('does not take the entry of the whole platform for a course', () => {
    httpService.value.set([{ ...CONSOLIDATED, courseId: null }, CONSOLIDATED, COURSE_KPI]);

    expect(service.courseKpis().map(entry => entry.courseId)).toEqual(['C-101']);
  });

  it('falls back to the first entry when no entry carries the platform marker', () => {
    httpService.value.set([COURSE_KPI]);

    expect(service.kpi()?.courseId).toBeNull();
    expect(service.kpi()?.responses).toBe(COURSE_KPI.responses);
  });

  describe('KPI export (HU22)', () => {
    it('builds the export endpoint of a course, encoding its id', () => {
      expect(courseKpisExportEndpoint('CURS-101')).toBe(
        '/backoffice/reports/courses/CURS-101/kpis/export',
      );
      expect(courseKpisExportEndpoint('curso con espacios')).toBe(
        '/backoffice/reports/courses/curso%20con%20espacios/kpis/export',
      );
      expect(PLATFORM_KPIS_EXPORT_ENDPOINT).toBe('/backoffice/reports/platform/kpis/export');
    });

    it('has an extension for every format of the export panel', () => {
      for (const option of REPORT_EXPORT_FORMATS) {
        expect(KPI_EXPORT_EXTENSIONS[option.format]).toMatch(/^[a-z]+$/);
      }
    });

    it('names the saved file by scope, day and format, never by the course id', () => {
      const day = new Date(2026, 9, 22, 18, 30);

      expect(kpiExportFileName('course', 'CSV', day)).toBe('kpis-curso_20261022.csv');
      expect(kpiExportFileName('course', 'PDF', day)).toBe('kpis-curso_20261022.pdf');
      expect(kpiExportFileName('platform', 'XLSX', day)).toBe('kpis-plataforma_20261022.xlsx');
      expect(kpiExportFileName('course', 'CSV', new Date(2026, 0, 5))).toBe(
        'kpis-curso_20260105.csv',
      );
    });

    it('asks for the file of a course with the format and no dates', () => {
      httpService.getBlobMock.mockReturnValue(of(new Blob(['data'], { type: 'application/pdf' })));

      service.downloadKpisExport('CURS-101', 'PDF');

      expect(httpService.getBlobMock).toHaveBeenCalledWith(
        '/backoffice/reports/courses/CURS-101/kpis/export',
        { params: { format: 'PDF' } },
      );
    });

    it('asks for the platform file when there is no course', () => {
      httpService.getBlobMock.mockReturnValue(of(new Blob(['data'], { type: 'text/csv' })));

      service.downloadKpisExport(null, 'XLSX');

      expect(httpService.getBlobMock).toHaveBeenCalledWith(
        '/backoffice/reports/platform/kpis/export',
        { params: { format: 'XLSX' } },
      );
    });
  });
});
