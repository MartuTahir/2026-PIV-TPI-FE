import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Alert } from '../../data-access/alerts.models';
import { ActiveAlertsListComponent } from './active-alerts-list.component';

describe('ActiveAlertsListComponent', () => {
  let component: ActiveAlertsListComponent;
  let fixture: ComponentFixture<ActiveAlertsListComponent>;

  const mockAlerts: Alert[] = [
    {
      id: 'al-1',
      thresholdId: 'th-1',
      indicator: 'FAILURE_RATE',
      courseId: 'CURS-2W2',
      currentValue: 55,
      status: 'ACTIVE',
      triggeredAt: '2026-10-07T12:00:00Z',
      resolvedAt: null,
      details: 'La tasa de reprobación superó el límite fijado.',
    },
    {
      id: 'al-2',
      thresholdId: 'th-2',
      indicator: 'INACTIVITY_DAYS',
      courseId: null,
      currentValue: 20,
      status: 'RESOLVED',
      triggeredAt: '2026-10-05T10:00:00Z',
      resolvedAt: '2026-10-06T15:00:00Z',
      details: null,
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ActiveAlertsListComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ActiveAlertsListComponent);
    component = fixture.componentInstance;
  });

  it('renders empty state when there are no alerts', () => {
    fixture.componentRef.setInput('alerts', []);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const empty = root.querySelector('generic-empty-state');
    expect(empty).toBeTruthy();
  });

  it('renders alert cards when alerts are provided', () => {
    fixture.componentRef.setInput('alerts', mockAlerts);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const cards = root.querySelectorAll('.alert-card');
    expect(cards.length).toBe(2);
  });

  it('emits resolve event when clicking resolve button on active alert', () => {
    fixture.componentRef.setInput('alerts', [mockAlerts[0]]);
    fixture.detectChanges();

    let resolvedAlert: Alert | undefined;
    component.resolve.subscribe((al: Alert) => {
      resolvedAlert = al;
    });

    const root = fixture.nativeElement as HTMLElement;
    const resolveBtn = root.querySelector<HTMLButtonElement>(
      '.alert-footer generic-button button',
    )!;
    resolveBtn.click();

    expect(resolvedAlert).toEqual(mockAlerts[0]);
  });

  it('renders technical backend breach details as user-friendly Spanish text', () => {
    const backendAlert: Alert = {
      id: 'al-backend',
      thresholdId: 'th-1',
      indicator: 'FAILURE_RATE',
      courseId: null,
      currentValue: 55,
      status: 'ACTIVE',
      triggeredAt: '2026-10-13T12:00:00Z',
      resolvedAt: null,
      details:
        'Indicator FAILURE_RATE breached threshold: current value=55 (boundaries: min=null, max=50)',
    };

    fixture.componentRef.setInput('alerts', [backendAlert]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const detailsEl = root.querySelector('.alert-details');

    expect(detailsEl?.textContent).toContain(
      'El valor registrado (55 %) superó el límite máximo tolerado de 50 %.',
    );
    expect(detailsEl?.textContent).not.toContain('breached threshold');
    expect(detailsEl?.textContent).not.toContain('boundaries');
  });

  it('renders manually resolved alerts with friendly Spanish text', () => {
    const resolvedAlert: Alert = {
      id: 'al-res',
      thresholdId: 'th-1',
      indicator: 'INACTIVITY_DAYS',
      courseId: null,
      currentValue: 25,
      status: 'RESOLVED',
      triggeredAt: '2026-10-10T12:00:00Z',
      resolvedAt: '2026-10-11T12:00:00Z',
      details: 'Alert resolved manually by administrator',
    };

    fixture.componentRef.setInput('alerts', [resolvedAlert]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const detailsEl = root.querySelector('.alert-details');

    expect(detailsEl?.textContent).toContain('Alerta resuelta manualmente por el administrador.');
  });
});
