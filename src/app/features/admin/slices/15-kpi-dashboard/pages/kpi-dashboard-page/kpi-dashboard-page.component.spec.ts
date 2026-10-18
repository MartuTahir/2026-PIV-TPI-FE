import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastService } from '../../../../../../core/services/toast.service';
import { ExportService } from '../../../07-admin-dashboard-shell/services/export.service';
import { CsatKpi } from '../../data-access/csat-kpi.models';
import { KpiDashboardService } from '../../data-access/kpi-dashboard.service';
import { KpiDashboardPageComponent } from './kpi-dashboard-page.component';

const PLATFORM_KPI: CsatKpi = {
  courseId: null,
  distribution: { '1': 12, '2': 18, '3': 40, '4': 80, '5': 150 },
  responses: 300,
  abstentions: 15,
  satisfiedPct: 76.7,
  detractorPct: 10,
  insufficientSample: false,
  availableAfterCourseClose: false,
};

const COURSE_KPI: CsatKpi = {
  courseId: 'CURS-101',
  distribution: { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5 },
  responses: 15,
  abstentions: 1,
  satisfiedPct: 60,
  detractorPct: 20,
  insufficientSample: false,
  availableAfterCourseClose: false,
};

describe('KpiDashboardPageComponent', () => {
  let fixture: ComponentFixture<KpiDashboardPageComponent>;
  let component: KpiDashboardPageComponent;
  let kpi: ReturnType<typeof signal<CsatKpi | null>>;
  let platformKpisValue: ReturnType<typeof signal<CsatKpi[] | undefined>>;
  let isLoading: ReturnType<typeof signal<boolean>>;
  let loadError: ReturnType<typeof signal<unknown>>;
  let reloadMock: ReturnType<typeof vi.fn>;
  let downloadCourseKpisCsvMock: ReturnType<typeof vi.fn>;
  let exportServiceMock: { saveBlob: ReturnType<typeof vi.fn> };
  let toastServiceMock: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const validBlob = new Blob(['col1,col2\nval1,val2'], { type: 'text/csv' });

  beforeEach(async () => {
    kpi = signal<CsatKpi | null>(PLATFORM_KPI);
    platformKpisValue = signal<CsatKpi[] | undefined>([PLATFORM_KPI, COURSE_KPI]);
    isLoading = signal(false);
    loadError = signal<unknown>(undefined);
    reloadMock = vi.fn();
    downloadCourseKpisCsvMock = vi.fn().mockReturnValue(of(validBlob));
    exportServiceMock = { saveBlob: vi.fn() };
    toastServiceMock = { success: vi.fn(), error: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [KpiDashboardPageComponent],
      providers: [
        {
          provide: KpiDashboardService,
          useValue: {
            kpi,
            platformKpis: {
              value: platformKpisValue,
              isLoading,
              error: loadError,
              reload: reloadMock,
            } as unknown as HttpResourceRef<CsatKpi[] | undefined>,
            downloadCourseKpisCsv: downloadCourseKpisCsvMock,
          },
        },
        {
          provide: ExportService,
          useValue: exportServiceMock,
        },
        {
          provide: ToastService,
          useValue: toastServiceMock,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(KpiDashboardPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders the consolidated KPI cards', () => {
    const text = host().textContent ?? '';
    expect(text).toContain('Satisfacción');
    expect(text).toContain('76.7 %');
    expect(text).toContain('Respuestas');
  });

  it('renders the distribution by stars', () => {
    const text = host().textContent ?? '';
    expect(text).toContain('Distribución por estrellas');
    expect(text).toContain('5 estrellas');
  });

  it('renders the distribution values while the KPI is available', () => {
    const values = Array.from(host().querySelectorAll('.star-row dd')).map(value =>
      (value.textContent ?? '').trim(),
    );
    expect(values).toEqual(['12', '18', '40', '80', '150']);
  });

  it('hides the distribution while the KPI is hidden by anonymity', () => {
    kpi.set({ ...PLATFORM_KPI, distribution: {}, insufficientSample: true });
    fixture.detectChanges();

    expect(host().querySelector('.kpi-distribution')).toBeNull();
    expect(host().querySelectorAll('.star-row').length).toBe(0);
  });

  it('shows a spinner while the KPIs load without data yet', () => {
    kpi.set(null);
    isLoading.set(true);
    fixture.detectChanges();

    expect(host().innerHTML).toContain('Cargando KPIs');
  });

  it('shows the load error callout when the platform query fails', () => {
    kpi.set(null);
    loadError.set(new Error('boom'));
    fixture.detectChanges();

    expect(host().textContent).toContain('Error al cargar KPIs');
  });

  it('retries the load when the retry button is clicked', () => {
    kpi.set(null);
    loadError.set(new Error('boom'));
    fixture.detectChanges();

    const retry = Array.from(host().querySelectorAll('button')).find(button =>
      (button.textContent ?? '').includes('Reintentar'),
    );
    expect(retry).toBeDefined();
    retry!.click();

    expect(reloadMock).toHaveBeenCalled();
  });

  it('shows the insufficient-sample warning when the sample is below PAR-18', () => {
    kpi.set({ ...PLATFORM_KPI, insufficientSample: true, satisfiedPct: null, detractorPct: null });
    fixture.detectChanges();

    expect(host().textContent).toContain('Muestra insuficiente');
  });

  it('shows the course-close warning when scores are deferred', () => {
    kpi.set({ ...PLATFORM_KPI, availableAfterCourseClose: true });
    fixture.detectChanges();

    expect(host().textContent).toContain('Disponible al cierre del curso');
  });

  it('shows the empty state when there are no KPIs', () => {
    kpi.set(null);
    fixture.detectChanges();

    expect(host().textContent).toContain('Sin KPIs');
  });

  describe('Export Toolbar & CSV Download (HU22 / S3-26)', () => {
    it('renders the export toolbar with course selector, date inputs, and CSV button', () => {
      expect(host().querySelector('.export-toolbar')).not.toBeNull();
      expect(host().querySelector('generic-select')).not.toBeNull();
      expect(host().querySelectorAll('generic-input').length).toBe(2);
      expect(host().querySelector('app-course-csv-button')).not.toBeNull();
    });

    it('defaults to a 30-day period ending today (SYS-05)', () => {
      expect(component.periodDays()).toBe(30);
      expect(component.isPeriodInvalid()).toBe(false);
      expect(component.periodError()).toBeNull();
    });

    it('allows changing the selected course', () => {
      expect(component.activeCourseId()).toBe('CURS-101');

      component.onCourseChange('CURS-202');
      expect(component.selectedCourseId()).toBe('CURS-202');
      expect(component.activeCourseId()).toBe('CURS-202');
    });

    it('flags period as invalid and blocks download when period is less than 7 days (SYS-05)', () => {
      component.fromDate.set('2026-10-15');
      component.toDate.set('2026-10-18'); // 3 days

      expect(component.periodDays()).toBe(3);
      expect(component.isPeriodInvalid()).toBe(true);
      expect(component.periodError()).toBe('El período mínimo es de 7 días (SYS-05).');

      component.downloadCourseCsv({ courseId: 'CURS-101' });
      expect(downloadCourseKpisCsvMock).not.toHaveBeenCalled();
    });

    it('downloads course KPI CSV and saves blob on success', () => {
      component.downloadCourseCsv({
        courseId: 'CURS-101',
        from: '2026-09-18',
        to: '2026-10-18',
      });

      expect(downloadCourseKpisCsvMock).toHaveBeenCalledWith('CURS-101', {
        from: '2026-09-18',
        to: '2026-10-18',
      });
      expect(exportServiceMock.saveBlob).toHaveBeenCalledWith(validBlob, 'kpis-curso-curs-101.csv');
      expect(toastServiceMock.success).toHaveBeenCalledWith(
        'Reporte descargado',
        'Se descargó el CSV del curso CURS-101',
      );
      expect(component.isDownloading()).toBe(false);
    });

    it('handles empty blob without saving and shows error toast', () => {
      const emptyBlob = new Blob([], { type: 'text/csv' });
      downloadCourseKpisCsvMock.mockReturnValue(of(emptyBlob));

      component.downloadCourseCsv({ courseId: 'CURS-101' });

      expect(exportServiceMock.saveBlob).not.toHaveBeenCalled();
      expect(toastServiceMock.error).toHaveBeenCalledWith(
        'Error al descargar',
        'El reporte CSV está vacío.',
      );
      expect(component.isDownloading()).toBe(false);
    });

    it('handles JSON error response blob without saving and shows error toast', () => {
      const jsonErrorBlob = new Blob(['{"error":"not found"}'], { type: 'application/json' });
      downloadCourseKpisCsvMock.mockReturnValue(of(jsonErrorBlob));

      component.downloadCourseCsv({ courseId: 'CURS-101' });

      expect(exportServiceMock.saveBlob).not.toHaveBeenCalled();
      expect(toastServiceMock.error).toHaveBeenCalledWith(
        'Error al descargar',
        'No se pudo generar el reporte CSV.',
      );
      expect(component.isDownloading()).toBe(false);
    });

    it('catches saveBlob exceptions safely and displays error toast', () => {
      exportServiceMock.saveBlob.mockImplementation(() => {
        throw new Error('Save failed');
      });

      component.downloadCourseCsv({ courseId: 'CURS-101' });

      expect(toastServiceMock.error).toHaveBeenCalledWith(
        'Error al guardar',
        'No se pudo guardar el archivo en el navegador.',
      );
      expect(component.isDownloading()).toBe(false);
    });

    it('handles HTTP error gracefully and displays error toast', () => {
      downloadCourseKpisCsvMock.mockReturnValue(throwError(() => new Error('Server error')));

      component.downloadCourseCsv({ courseId: 'CURS-101' });

      expect(exportServiceMock.saveBlob).not.toHaveBeenCalled();
      expect(toastServiceMock.error).toHaveBeenCalledWith(
        'Error al descargar',
        'No se pudo descargar el reporte CSV',
      );
      expect(component.isDownloading()).toBe(false);
    });
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }
});
