import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { ToastService } from '../../../../../../core/services/toast.service';
import { ExportService } from '../../../07-admin-dashboard-shell/services/export.service';
import { KpiDashboardService } from '../../data-access/kpi-dashboard.service';
import { CourseCsvButtonComponent } from './course-csv-button.component';

describe('CourseCsvButtonComponent', () => {
  let fixture: ComponentFixture<CourseCsvButtonComponent>;
  let component: CourseCsvButtonComponent;
  let kpiService: { downloadCourseKpisCsv: ReturnType<typeof vi.fn> };
  let exportService: { saveBlob: ReturnType<typeof vi.fn> };
  let toastService: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const testBlob = new Blob(['col1,col2\nval1,val2'], { type: 'text/csv' });

  beforeEach(async () => {
    TestBed.resetTestingModule();
    kpiService = {
      downloadCourseKpisCsv: vi.fn().mockReturnValue(of(testBlob)),
    };
    exportService = {
      saveBlob: vi.fn(),
    };
    toastService = {
      success: vi.fn(),
      error: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [CourseCsvButtonComponent],
      providers: [
        { provide: KpiDashboardService, useValue: kpiService },
        { provide: ExportService, useValue: exportService },
        { provide: ToastService, useValue: toastService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CourseCsvButtonComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  const buttonElement = (): HTMLButtonElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('button');

  it('renders with "Descargar CSV" and disabled when no courseId is set', () => {
    fixture.detectChanges();
    const btn = buttonElement();
    expect(btn).not.toBeNull();
    expect(btn?.textContent?.trim()).toBe('Descargar CSV');
    expect(btn?.disabled).toBe(true);
  });

  it('enables the button when a valid courseId is provided', () => {
    fixture.componentRef.setInput('courseId', 'CURS-101');
    fixture.detectChanges();

    const btn = buttonElement();
    expect(btn?.disabled).toBe(false);
  });

  it('keeps the button disabled if disabled input is set to true', () => {
    fixture.componentRef.setInput('courseId', 'CURS-101');
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    const btn = buttonElement();
    expect(btn?.disabled).toBe(true);
  });

  it('downloads the CSV on click and saves the blob with default filename', () => {
    fixture.componentRef.setInput('courseId', 'CURS-101');
    fixture.detectChanges();

    const startedSpy = vi.fn();
    const completedSpy = vi.fn();
    component.downloadStarted.subscribe(startedSpy);
    component.downloadCompleted.subscribe(completedSpy);

    const btn = buttonElement();
    btn?.click();
    fixture.detectChanges();

    expect(startedSpy).toHaveBeenCalledWith('CURS-101');
    expect(kpiService.downloadCourseKpisCsv).toHaveBeenCalledWith('CURS-101', undefined);
    expect(exportService.saveBlob).toHaveBeenCalledWith(testBlob, 'kpis-curso-curs-101.csv');
    expect(toastService.success).toHaveBeenCalledWith(
      'Reporte descargado',
      'Se descargó el CSV del curso CURS-101',
    );
    expect(completedSpy).toHaveBeenCalledWith(testBlob);
    expect(component.downloading()).toBe(false);
  });

  it('passes date range parameters when from and to are set', () => {
    fixture.componentRef.setInput('courseId', 'CURS-202');
    fixture.componentRef.setInput('from', '2026-09-18');
    fixture.componentRef.setInput('to', '2026-10-18');
    fixture.detectChanges();

    component.download();

    expect(kpiService.downloadCourseKpisCsv).toHaveBeenCalledWith('CURS-202', {
      from: '2026-09-18',
      to: '2026-10-18',
    });
  });

  it('uses a custom filename when provided', () => {
    fixture.componentRef.setInput('courseId', 'CURS-101');
    fixture.componentRef.setInput('filename', 'reporte-personalizado.csv');
    fixture.detectChanges();

    component.download();

    expect(exportService.saveBlob).toHaveBeenCalledWith(testBlob, 'reporte-personalizado.csv');
  });

  it('handles download errors gracefully by alerting and resetting state', () => {
    const errorObj = new Error('Network failure');
    kpiService.downloadCourseKpisCsv.mockReturnValue(throwError(() => errorObj));

    fixture.componentRef.setInput('courseId', 'CURS-101');
    fixture.detectChanges();

    const failedSpy = vi.fn();
    component.downloadFailed.subscribe(failedSpy);

    component.download();
    fixture.detectChanges();

    expect(toastService.error).toHaveBeenCalledWith(
      'Error al descargar',
      'No se pudo descargar el reporte CSV',
    );
    expect(failedSpy).toHaveBeenCalledWith(errorObj);
    expect(component.downloading()).toBe(false);
  });

  it('does nothing when download is called while disabled or downloading', () => {
    fixture.componentRef.setInput('courseId', 'CURS-101');
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    component.download();
    expect(kpiService.downloadCourseKpisCsv).not.toHaveBeenCalled();
  });
});
