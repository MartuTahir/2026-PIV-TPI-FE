import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';

import { CsatKpi } from './csat-kpi.models';
import {
  KpiDashboardService,
  KPI_ENDPOINT,
  courseKpisCsvEndpoint,
  courseKpiCsvFileName,
} from './kpi-dashboard.service';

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

  it('queries the platform KPIs through HttpGenericService', () => {
    expect(httpService.capturedRequestFn?.()).toBe(KPI_ENDPOINT);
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

  describe('CSV download helpers and methods (HU22 / S3-26)', () => {
    it('builds the correct CSV endpoint for a course', () => {
      expect(courseKpisCsvEndpoint('CURS-101')).toBe(
        '/backoffice/reports/courses/CURS-101/kpis.csv',
      );
      expect(courseKpisCsvEndpoint('curso con espacios')).toBe(
        '/backoffice/reports/courses/curso%20con%20espacios/kpis.csv',
      );
    });

    it('formats a clean readable CSV filename without special characters', () => {
      expect(courseKpiCsvFileName('CURS-101')).toBe('kpis-curso-curs-101.csv');
      expect(courseKpiCsvFileName('CURSO 2W2')).toBe('kpis-curso-curso-2w2.csv');
    });

    it('calls httpService.getBlob with the course CSV endpoint and optional date params', () => {
      const mockBlob = new Blob(['data'], { type: 'text/csv' });
      httpService.getBlobMock.mockReturnValue(of(mockBlob));

      service.downloadCourseKpisCsv('CURS-101', { from: '2026-09-18', to: '2026-10-18' });

      expect(httpService.getBlobMock).toHaveBeenCalledWith(
        '/backoffice/reports/courses/CURS-101/kpis.csv',
        { params: { from: '2026-09-18', to: '2026-10-18' } },
      );
    });

    it('calls httpService.getBlob without params when date range is omitted', () => {
      const mockBlob = new Blob(['data'], { type: 'text/csv' });
      httpService.getBlobMock.mockReturnValue(of(mockBlob));

      service.downloadCourseKpisCsv('CURS-101');

      expect(httpService.getBlobMock).toHaveBeenCalledWith(
        '/backoffice/reports/courses/CURS-101/kpis.csv',
        { params: undefined },
      );
    });
  });
});
