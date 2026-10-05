import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../../core/http';
import {
  caseConverterInterceptor,
  SKIP_CASE_CONVERSION,
} from '../../../../../core/interceptors/case-converter.interceptor';

import { ReportExportJob } from './report-export.models';
import {
  EXPORT_POLL_INTERVAL_MS,
  EXPORT_POLL_TIMEOUT_MS,
  EXPORT_STILL_RUNNING_MESSAGE,
  REPORT_EXPORTS_ENDPOINT,
  ReportExportService,
} from './report-export.service';

const URL = '/api' + REPORT_EXPORTS_ENDPOINT;

function job(overrides: Partial<ReportExportJob> = {}): ReportExportJob {
  return {
    jobId: 'job-1',
    status: 'PENDING',
    exportType: 'COHORT_SUMMARY',
    format: 'CSV',
    courseId: 'CURS-2W2',
    downloadUrl: null,
    expiresAt: null,
    createdAt: '2026-10-04T12:00:00Z',
    completedAt: null,
    errorMessage: null,
    ...overrides,
  };
}

describe('ReportExportService', () => {
  let service: ReportExportService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        HttpGenericService,
      ],
    });
    service = TestBed.inject(ReportExportService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    vi.useRealTimers();
  });

  describe('request', () => {
    it('posts the report as CSV with the trimmed course, skipping case conversion', () => {
      let accepted: ReportExportJob | undefined;
      service
        .request({ exportType: 'TEACHER_PANEL', courseId: '  CURS-2W2  ' })
        .subscribe(created => (accepted = created));

      const req = httpTesting.expectOne(URL);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        exportType: 'TEACHER_PANEL',
        format: 'CSV',
        courseId: 'CURS-2W2',
      });
      expect(req.request.context.get(SKIP_CASE_CONVERSION)).toBe(true);
      req.flush(job({ exportType: 'TEACHER_PANEL' }), { status: 202, statusText: 'Accepted' });

      expect(accepted?.jobId).toBe('job-1');
    });

    it('leaves the course out when it is blank, so the platform is exported', () => {
      service.request({ exportType: 'DYNAMIC_METRICS', courseId: '   ' }).subscribe();

      const req = httpTesting.expectOne(URL);
      expect(req.request.body).toEqual({ exportType: 'DYNAMIC_METRICS', format: 'CSV' });
      req.flush(job({ exportType: 'DYNAMIC_METRICS', courseId: null }));
    });
  });

  it('reads the state of a job, encoding its id', () => {
    service.status('job 1/x').subscribe();

    const req = httpTesting.expectOne(`${URL}/job%201%2Fx`);
    expect(req.request.method).toBe('GET');
    expect(req.request.context.get(SKIP_CASE_CONVERSION)).toBe(true);
    req.flush(job());
  });

  it('downloads the CSV as a blob', () => {
    let file: Blob | undefined;
    service.download('job-1').subscribe(blob => (file = blob));

    const req = httpTesting.expectOne(`${URL}/job-1/download`);
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['a,b'], { type: 'text/csv' }));

    expect(file).toBeInstanceOf(Blob);
  });

  describe('track', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    it('polls until the job is completed and then stops', () => {
      const states: string[] = [];
      let completed = false;
      service.track('job-1').subscribe({
        next: state => states.push(state.status),
        complete: () => (completed = true),
      });

      vi.advanceTimersByTime(0);
      httpTesting.expectOne(`${URL}/job-1`).flush(job({ status: 'PENDING' }));
      vi.advanceTimersByTime(EXPORT_POLL_INTERVAL_MS);
      httpTesting.expectOne(`${URL}/job-1`).flush(job({ status: 'PROCESSING' }));
      vi.advanceTimersByTime(EXPORT_POLL_INTERVAL_MS);
      httpTesting.expectOne(`${URL}/job-1`).flush(job({ status: 'COMPLETED' }));
      vi.advanceTimersByTime(EXPORT_POLL_INTERVAL_MS * 3);

      expect(states).toEqual(['PENDING', 'PROCESSING', 'COMPLETED']);
      expect(completed).toBe(true);
      httpTesting.expectNone(`${URL}/job-1`);
    });

    it('stops at a failed job and keeps its message', () => {
      let last: ReportExportJob | undefined;
      service.track('job-1').subscribe(state => (last = state));

      vi.advanceTimersByTime(0);
      httpTesting
        .expectOne(`${URL}/job-1`)
        .flush(job({ status: 'FAILED', errorMessage: 'No hay datos del curso' }));
      vi.advanceTimersByTime(EXPORT_POLL_INTERVAL_MS * 2);

      expect(last?.status).toBe('FAILED');
      expect(last?.errorMessage).toBe('No hay datos del curso');
    });

    it('gives up with a clear message when the job is still running after the timeout', () => {
      let failure: Error | undefined;
      service.track('job-1').subscribe({ error: (error: Error) => (failure = error) });

      for (let elapsed = 0; elapsed < EXPORT_POLL_TIMEOUT_MS; elapsed += EXPORT_POLL_INTERVAL_MS) {
        vi.advanceTimersByTime(elapsed === 0 ? 0 : EXPORT_POLL_INTERVAL_MS);
        httpTesting.match(`${URL}/job-1`).forEach(req => req.flush(job({ status: 'PROCESSING' })));
      }
      vi.advanceTimersByTime(EXPORT_POLL_INTERVAL_MS);
      httpTesting.match(`${URL}/job-1`).forEach(req => req.flush(job({ status: 'PROCESSING' })));

      expect(failure?.message).toBe(EXPORT_STILL_RUNNING_MESSAGE);
    });
  });
});
