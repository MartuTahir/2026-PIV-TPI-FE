import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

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

describe('KpiDashboardPageComponent', () => {
  let fixture: ComponentFixture<KpiDashboardPageComponent>;
  let kpi: ReturnType<typeof signal<CsatKpi | null>>;
  let isLoading: ReturnType<typeof signal<boolean>>;
  let loadError: ReturnType<typeof signal<unknown>>;
  let reloadMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    kpi = signal<CsatKpi | null>(PLATFORM_KPI);
    isLoading = signal(false);
    loadError = signal<unknown>(undefined);
    reloadMock = vi.fn();
    await TestBed.configureTestingModule({
      imports: [KpiDashboardPageComponent],
      providers: [
        {
          provide: KpiDashboardService,
          useValue: {
            kpi,
            platformKpis: {
              isLoading,
              error: loadError,
              reload: reloadMock,
            } as unknown as HttpResourceRef<CsatKpi[] | undefined>,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(KpiDashboardPageComponent);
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

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }
});
