import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastService } from '../../../../../core/services/toast.service';

import { ExportService } from './export.service';
import { ReportExportJob } from './report-export.models';
import { ReportExportService } from './report-export.service';
import { ReportExportTracker } from './report-export-tracker.service';

function job(overrides: Partial<ReportExportJob> = {}): ReportExportJob {
  return {
    jobId: 'job-1',
    status: 'PENDING',
    exportType: 'COHORT_SUMMARY',
    format: 'CSV',
    courseId: 'CURS-2W2',
    downloadUrl: null,
    expiresAt: null,
    createdAt: null,
    completedAt: null,
    errorMessage: null,
    ...overrides,
  };
}

describe('ReportExportTracker', () => {
  let tracker: ReportExportTracker;
  let requestSubject: Subject<ReportExportJob>;
  let trackSubject: Subject<ReportExportJob>;
  let downloadSubject: Subject<Blob>;
  let api: {
    request: ReturnType<typeof vi.fn>;
    track: ReturnType<typeof vi.fn>;
    download: ReturnType<typeof vi.fn>;
  };
  let saveBlob: ReturnType<typeof vi.fn>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    requestSubject = new Subject<ReportExportJob>();
    trackSubject = new Subject<ReportExportJob>();
    downloadSubject = new Subject<Blob>();
    api = {
      request: vi.fn(() => requestSubject.asObservable()),
      track: vi.fn(() => trackSubject.asObservable()),
      download: vi.fn(() => downloadSubject.asObservable()),
    };
    saveBlob = vi.fn();
    toast = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        ReportExportTracker,
        { provide: ReportExportService, useValue: api },
        { provide: ExportService, useValue: { saveBlob } },
        { provide: ToastService, useValue: toast },
      ],
    });
    tracker = TestBed.inject(ReportExportTracker);
  });

  describe('request', () => {
    it('adds the accepted job on top and follows it until it ends', () => {
      tracker.jobs.set([job({ jobId: 'older', status: 'COMPLETED' })]);

      tracker.request({ exportType: 'COHORT_SUMMARY', courseId: 'CURS-2W2' });
      expect(tracker.submitting()).toBe(true);
      requestSubject.next(job());

      expect(tracker.submitting()).toBe(false);
      expect(tracker.jobs().map(current => current.jobId)).toEqual(['job-1', 'older']);
      expect(api.track).toHaveBeenCalledWith('job-1');

      trackSubject.next(job({ status: 'PROCESSING' }));
      trackSubject.next(job({ status: 'COMPLETED', expiresAt: '2026-10-05T12:00:00Z' }));

      expect(tracker.jobs()[0].status).toBe('COMPLETED');
      expect(tracker.jobs()[1].jobId).toBe('older');
    });

    it('ignores a second request while the first is being sent', () => {
      tracker.request({ exportType: 'DYNAMIC_METRICS' });
      tracker.request({ exportType: 'DYNAMIC_METRICS' });

      expect(api.request).toHaveBeenCalledTimes(1);
    });

    it('explains a 403 as a course out of the caller scope', () => {
      tracker.request({ exportType: 'TEACHER_PANEL', courseId: 'OTHER' });
      requestSubject.error(new HttpErrorResponse({ status: 403, error: { message: 'Forbidden' } }));

      expect(tracker.error()).toBe('No tenés acceso a los reportes de ese curso.');
      expect(tracker.submitting()).toBe(false);
      expect(tracker.jobs()).toEqual([]);
    });

    it('shows the backend message of any other failed request', () => {
      tracker.request({ exportType: 'COHORT_SUMMARY' });
      requestSubject.error(
        new HttpErrorResponse({
          status: 400,
          error: { message: 'Course ID is mandatory for cohort and panel reports' },
        }),
      );

      expect(tracker.error()).toBe('Course ID is mandatory for cohort and panel reports');
    });

    it('keeps the job with the reason when the follow-up gives up', () => {
      tracker.request({ exportType: 'COHORT_SUMMARY', courseId: 'CURS-2W2' });
      requestSubject.next(job());

      trackSubject.error(new Error('El export sigue en proceso.'));

      expect(tracker.jobs()[0].status).toBe('PENDING');
      expect(tracker.jobs()[0].errorMessage).toBe('El export sigue en proceso.');
    });
  });

  describe('download', () => {
    it('saves the CSV with a readable file name', () => {
      const completed = job({ status: 'COMPLETED' });

      tracker.download(completed);
      expect(tracker.downloadingJobId()).toBe('job-1');
      const blob = new Blob(['a,b']);
      downloadSubject.next(blob);

      expect(saveBlob).toHaveBeenCalledWith(blob, 'resumen-de-cohorte-CURS-2W2.csv');
      expect(tracker.downloadingJobId()).toBeNull();
    });

    it('does not download a job that is not completed or while another download runs', () => {
      tracker.download(job({ status: 'PROCESSING' }));
      expect(api.download).not.toHaveBeenCalled();

      tracker.download(job({ status: 'COMPLETED' }));
      tracker.download(job({ jobId: 'job-2', status: 'COMPLETED' }));

      expect(api.download).toHaveBeenCalledTimes(1);
    });

    it('marks the job as expired when the link is gone (410)', () => {
      const completed = job({ status: 'COMPLETED' });
      tracker.jobs.set([completed]);

      tracker.download(completed);
      downloadSubject.error(new HttpErrorResponse({ status: 410 }));

      expect(tracker.jobs()[0].status).toBe('EXPIRED');
      expect(tracker.error()).toBeNull();
      expect(saveBlob).not.toHaveBeenCalled();
    });

    it('shows any other download failure', () => {
      tracker.download(job({ status: 'COMPLETED' }));
      downloadSubject.error(new HttpErrorResponse({ status: 500, error: null }));

      expect(tracker.error()).toBe('La solicitud falló (500).');
      expect(tracker.downloadingJobId()).toBeNull();
    });
  });

  describe('ready notice (#299)', () => {
    function startExport(): void {
      tracker.request({ exportType: 'COHORT_SUMMARY', courseId: 'CURS-2W2' });
      requestSubject.next(job());
    }

    it('announces an export that becomes ready and keeps it as the notice with its link', () => {
      startExport();
      trackSubject.next(job({ status: 'PROCESSING' }));
      expect(tracker.readyJob()).toBeNull();

      trackSubject.next(job({ status: 'COMPLETED', expiresAt: '2026-10-05T12:00:00Z' }));

      expect(tracker.readyJob()?.jobId).toBe('job-1');
      expect(toast.success).toHaveBeenCalledWith(
        'Tu CSV está listo',
        'Resumen de cohorte (CURS-2W2)',
      );
    });

    it('announces it once even if the same state arrives again', () => {
      startExport();
      trackSubject.next(job({ status: 'COMPLETED' }));
      trackSubject.next(job({ status: 'COMPLETED' }));

      expect(toast.success).toHaveBeenCalledTimes(1);
    });

    it('announces a failed export with its reason and leaves no ready notice', () => {
      startExport();
      trackSubject.next(job({ status: 'FAILED', errorMessage: 'No hay datos del curso' }));

      expect(toast.error).toHaveBeenCalledWith(
        'No se pudo generar el CSV',
        'No hay datos del curso',
      );
      expect(tracker.readyJob()).toBeNull();
    });

    it('clears the notice once its file is downloaded', () => {
      startExport();
      trackSubject.next(job({ status: 'COMPLETED' }));

      tracker.download(tracker.jobs()[0]);
      downloadSubject.next(new Blob(['a,b']));

      expect(tracker.readyJob()).toBeNull();
    });

    it('clears the notice when its link already expired (410)', () => {
      startExport();
      trackSubject.next(job({ status: 'COMPLETED' }));

      tracker.download(tracker.jobs()[0]);
      downloadSubject.error(new HttpErrorResponse({ status: 410 }));

      expect(tracker.readyJob()).toBeNull();
    });

    it('hides the notice when the admin dismisses it', () => {
      startExport();
      trackSubject.next(job({ status: 'COMPLETED' }));

      tracker.dismissReady();

      expect(tracker.readyJob()).toBeNull();
    });
  });
});
