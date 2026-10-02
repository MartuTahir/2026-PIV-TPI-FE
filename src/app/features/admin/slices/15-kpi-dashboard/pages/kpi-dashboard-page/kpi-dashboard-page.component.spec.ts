import { ComponentFixture, TestBed } from '@angular/core/testing';

import { KpiDashboardService } from '../../data-access/kpi-dashboard.service';
import { KpiDashboardPageComponent } from './kpi-dashboard-page.component';

describe('KpiDashboardPageComponent', () => {
  let fixture: ComponentFixture<KpiDashboardPageComponent>;
  let component: KpiDashboardPageComponent;
  let service: KpiDashboardService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [KpiDashboardPageComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(KpiDashboardPageComponent);
    component = fixture.componentInstance;
    service = TestBed.inject(KpiDashboardService);
    fixture.detectChanges();
  });

  it('renders the stub KPI cards', () => {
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

  it('shows the insufficient-sample warning when the sample is below PAR-18', () => {
    service.kpi.set({
      ...service.kpi()!,
      insufficientSample: true,
      satisfiedPct: null,
      detractorPct: null,
    });
    fixture.detectChanges();

    expect(host().textContent).toContain('Muestra insuficiente');
  });

  it('shows the course-close warning when scores are deferred', () => {
    service.kpi.set({ ...service.kpi()!, availableAfterCourseClose: true });
    fixture.detectChanges();

    expect(host().textContent).toContain('Disponible al cierre del curso');
  });

  it('shows the empty state when there are no KPIs', () => {
    service.kpi.set(null);
    fixture.detectChanges();

    expect(host().textContent).toContain('Sin KPIs');
  });

  it('formats a percentage and a hidden value', () => {
    expect(component.formatPercent(76.7)).toBe('76.7 %');
    expect(component.formatPercent(null)).toBe('—');
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }
});
