import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { Observable, Subject } from 'rxjs';
import { vi } from 'vitest';

import { ExportService } from '../../services/export.service';
import { ReportExportJob } from '../../services/report-export.models';
import { ReportExportService } from '../../services/report-export.service';
import { ReportExportPanelComponent } from '../../ui/report-export-panel/report-export-panel.component';
import { ReportExportSectionComponent } from './report-export-section.component';

describe('ReportExportSectionComponent', () => {
  let fixture: ComponentFixture<ReportExportSectionComponent>;
  let requests: Subject<ReportExportJob>;
  let api: {
    request: ReturnType<typeof vi.fn>;
    track: ReturnType<typeof vi.fn>;
    download: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    requests = new Subject<ReportExportJob>();
    api = {
      request: vi.fn((): Observable<ReportExportJob> => requests.asObservable()),
      track: vi.fn((): Observable<ReportExportJob> => new Subject<ReportExportJob>()),
      download: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [ReportExportSectionComponent],
      providers: [
        { provide: ReportExportService, useValue: api },
        { provide: ExportService, useValue: { exportToJson: vi.fn(), exportToCsv: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ReportExportSectionComponent);
    fixture.detectChanges();
  });

  const panel = (): ReportExportPanelComponent =>
    fixture.debugElement.query(By.directive(ReportExportPanelComponent))
      .componentInstance as ReportExportPanelComponent;

  it('sends the export asked in the panel and lists the accepted job (09-T2)', () => {
    panel().exportRequested.emit({ exportType: 'COHORT_SUMMARY', courseId: 'CURS-2W2' });
    requests.next({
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
    });
    fixture.detectChanges();

    expect(api.request).toHaveBeenCalledWith({
      exportType: 'COHORT_SUMMARY',
      courseId: 'CURS-2W2',
    });
    expect(api.track).toHaveBeenCalledWith('job-1');
    expect(
      panel()
        .jobs()
        .map(job => job.jobId),
    ).toEqual(['job-1']);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Pendiente');
  });
});
