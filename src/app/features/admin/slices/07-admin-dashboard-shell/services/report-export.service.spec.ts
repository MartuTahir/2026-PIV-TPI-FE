import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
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

/** The job as the backend sends it (ExportJobResponseDto, snake_case). */
function wire(state: ReportExportJob): Record<string, unknown> {
  return {
    job_id: state.jobId,
    status: state.status,
    export_type: state.exportType,
    format: state.format,
    course_id: state.courseId,
    download_url: state.downloadUrl,
    expires_at: state.expiresAt,
    created_at: state.createdAt,
    completed_at: state.completedAt,
    error_message: state.errorMessage,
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
    it('posts the report as CSV in snake_case with the trimmed course', () => {
      let accepted: ReportExportJob | undefined;
      service
        .request({ exportType: 'TEACHER_PANEL', courseId: '  CURS-2W2  ' })
        .subscribe(created => (accepted = created));

      const req = httpTesting.expectOne(URL);
      expect(req.request.method).toBe('POST');
      expect(req.request.context.get(SKIP_CASE_CONVERSION)).toBe(false);
      expect(req.request.body).toEqual({
        export_type: 'TEACHER_PANEL',
        format: 'CSV',
        course_id: 'CURS-2W2',
      });
      req.flush(wire(job({ exportType: 'TEACHER_PANEL' })), {
        status: 202,
        statusText: 'Accepted',
      });

      expect(accepted).toEqual(job({ exportType: 'TEACHER_PANEL' }));
    });

    it('leaves the course out when it is blank, so the platform is exported', () => {
      service.request({ exportType: 'DYNAMIC_METRICS', courseId: '   ' }).subscribe();

      const req = httpTesting.expectOne(URL);
      expect(req.request.body).toEqual({ export_type: 'DYNAMIC_METRICS', format: 'CSV' });
      req.flush(wire(job({ exportType: 'DYNAMIC_METRICS', courseId: null })));
    });

    it('reads the validation error of the backend', () => {
      let message: string | undefined;
      service.request({ exportType: 'TEACHER_PANEL', courseId: 'CURS-2W2' }).subscribe({
        error: (error: HttpErrorResponse) =>
          (message = (error.error as { message?: string } | null)?.message),
      });

      httpTesting
        .expectOne(URL)
        .flush(
          { status: 400, error: 'Bad Request', message: 'export_type is mandatory' },
          { status: 400, statusText: 'Bad Request' },
        );

      expect(message).toBe('export_type is mandatory');
    });

    it('sends the format the admin picked (#299)', () => {
      service.request({ exportType: 'DYNAMIC_METRICS', format: 'PDF' }).subscribe();

      const req = httpTesting.expectOne(URL);
      expect(req.request.body).toEqual({ export_type: 'DYNAMIC_METRICS', format: 'PDF' });
      req.flush(wire(job({ exportType: 'DYNAMIC_METRICS', courseId: null })));
    });
  });

  it('reads the state of a job in camelCase, encoding its id', () => {
    let state: ReportExportJob | undefined;
    const completed = job({
      status: 'COMPLETED',
      downloadUrl: '/reports/exports/job-1/download',
      expiresAt: '2026-10-05T12:00:00Z',
      completedAt: '2026-10-04T12:01:00Z',
    });
    service.status('job 1/x').subscribe(read => (state = read));

    const req = httpTesting.expectOne(`${URL}/job%201%2Fx`);
    expect(req.request.method).toBe('GET');
    req.flush(wire(completed));

    expect(state).toEqual(completed);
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
      httpTesting.expectOne(`${URL}/job-1`).flush(wire(job({ status: 'PENDING' })));
      vi.advanceTimersByTime(EXPORT_POLL_INTERVAL_MS);
      httpTesting.expectOne(`${URL}/job-1`).flush(wire(job({ status: 'PROCESSING' })));
      vi.advanceTimersByTime(EXPORT_POLL_INTERVAL_MS);
      httpTesting.expectOne(`${URL}/job-1`).flush(wire(job({ status: 'COMPLETED' })));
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
        .flush(wire(job({ status: 'FAILED', errorMessage: 'No hay datos del curso' })));
      vi.advanceTimersByTime(EXPORT_POLL_INTERVAL_MS * 2);

      expect(last?.status).toBe('FAILED');
      expect(last?.errorMessage).toBe('No hay datos del curso');
    });

    it('gives up with a clear message when the job is still running after the timeout', () => {
      let failure: Error | undefined;
      service.track('job-1').subscribe({ error: (error: Error) => (failure = error) });

      for (let elapsed = 0; elapsed < EXPORT_POLL_TIMEOUT_MS; elapsed += EXPORT_POLL_INTERVAL_MS) {
        vi.advanceTimersByTime(elapsed === 0 ? 0 : EXPORT_POLL_INTERVAL_MS);
        httpTesting
          .match(`${URL}/job-1`)
          .forEach(req => req.flush(wire(job({ status: 'PROCESSING' }))));
      }
      vi.advanceTimersByTime(EXPORT_POLL_INTERVAL_MS);
      httpTesting
        .match(`${URL}/job-1`)
        .forEach(req => req.flush(wire(job({ status: 'PROCESSING' }))));

      expect(failure?.message).toBe(EXPORT_STILL_RUNNING_MESSAGE);
    });
  });
});
