import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { Alert } from '../../data-access/alerts.models';
import { ActiveAlertsListComponent, PLATFORM_ONLY } from './active-alerts-list.component';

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
      providers: [
        provideSpanishI18n(),
        {
          provide: AdminCourseCatalogService,
          useValue: { entries: signal([]), ensureLoaded: vi.fn() },
        },
        // The page that holds the list provides this lookup, which names the courses the picker offers.
        {
          provide: CourseLookupService,
          useValue: {
            names: signal(new Map([['CURS-2W2', 'Programación IV']])),
            request: vi.fn(),
          },
        },
      ],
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
      '.alert-footer generic-button[variant="success"] button',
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

  it('displays visible Activa and Resuelta status badges', () => {
    fixture.componentRef.setInput('alerts', mockAlerts);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const badges = root.querySelectorAll('.alert-status-badge generic-badge');

    expect(badges.length).toBe(2);
    expect(badges[0].textContent).toContain('Activa');
    expect(badges[1].textContent).toContain('Resuelta');
  });

  it('shows the course by its name, never by its identifier', () => {
    fixture.componentRef.setInput('alerts', [mockAlerts[0]]);
    fixture.componentRef.setInput('courseNames', new Map([['CURS-2W2', 'Programación IV']]));
    fixture.detectChanges();

    const card = (fixture.nativeElement as HTMLElement).querySelector('.alert-card');
    expect(card?.textContent).toContain('Programación IV');
    expect(card?.textContent).not.toContain('CURS-2W2');
  });

  it('says the course has no name, never shows its identifier, when it cannot be read', () => {
    fixture.componentRef.setInput('alerts', [mockAlerts[0]]);
    fixture.detectChanges();

    const card = (fixture.nativeElement as HTMLElement).querySelector('.alert-card');
    expect(card?.textContent).toContain('Curso sin nombre');
    expect(card?.textContent).not.toContain('CURS-2W2');
  });

  it('displays configured duration when present on alert', () => {
    const alertWithDuration: Alert = {
      ...mockAlerts[0],
      durationMinutes: 45,
    };

    fixture.componentRef.setInput('alerts', [alertWithDuration]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const durationEl = root.querySelector('.duration-row');

    expect(durationEl?.textContent).toContain('45 min');
  });

  it('filters alerts by indicator name or Spanish label', () => {
    fixture.componentRef.setInput('alerts', mockAlerts);
    fixture.detectChanges();

    component.searchName.set('reprobación');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const cards = root.querySelectorAll('.alert-card');
    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('Tasa de reprobación');
  });

  describe('course filter', () => {
    function pickerOptions(): string[] {
      const root = fixture.nativeElement as HTMLElement;
      root.querySelector<HTMLInputElement>('app-course-picker input')!.click();
      fixture.detectChanges();
      return Array.from(root.querySelectorAll('app-course-picker [role="option"]')).map(
        option => option.textContent?.trim() ?? '',
      );
    }

    beforeEach(() => {
      fixture.componentRef.setInput('alerts', mockAlerts);
      fixture.componentRef.setInput('courseNames', new Map([['CURS-2W2', 'Programación IV']]));
      fixture.detectChanges();
    });

    it('uses the shared course picker, not a text box', () => {
      const root = fixture.nativeElement as HTMLElement;

      expect(root.querySelector('app-course-picker')).not.toBeNull();
      // The only text box left is the search by name.
      expect(root.querySelectorAll('generic-input').length).toBe(1);
    });

    it('offers every course, and the platform alone because some alert has no course', () => {
      expect(pickerOptions()).toEqual([
        'Todos los cursos',
        'Solo plataforma (global)',
        'Programación IV',
      ]);
    });

    it('does not offer the platform alone when every alert belongs to a course', () => {
      fixture.componentRef.setInput('alerts', [mockAlerts[0]]);
      fixture.detectChanges();

      expect(pickerOptions()).toEqual(['Todos los cursos', 'Programación IV']);
    });

    it('filters alerts by the course picked', () => {
      component.courseFilter.set('CURS-2W2');
      fixture.detectChanges();

      const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('.alert-card');
      expect(cards.length).toBe(1);
      expect(cards[0].textContent).toContain('Programación IV');
    });

    it('filters the alerts that belong to no course when only the platform is picked', () => {
      component.courseFilter.set(PLATFORM_ONLY);
      fixture.detectChanges();

      const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('.alert-card');
      expect(cards.length).toBe(1);
      expect(cards[0].textContent).toContain('Global');
    });

    it('shows every alert again when all the courses are picked', () => {
      component.courseFilter.set('CURS-2W2');
      component.courseFilter.set('');
      fixture.detectChanges();

      expect((fixture.nativeElement as HTMLElement).querySelectorAll('.alert-card').length).toBe(2);
    });
  });

  it('renders empty state when search filters match no alerts', () => {
    fixture.componentRef.setInput('alerts', mockAlerts);
    fixture.detectChanges();

    component.searchName.set('inexistente');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const empty = root.querySelector('generic-empty-state');
    expect(empty).toBeTruthy();
    expect(empty?.textContent).toContain('Sin resultados');
    // Bound, not a static attribute: no native tooltip over the whole empty state.
    expect(empty?.hasAttribute('title')).toBe(false);
  });

  it('renders enabled [ Notificar Alumnos ] button on active alerts without notifiedAt', () => {
    fixture.componentRef.setInput('alerts', [mockAlerts[0]]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const notifyBtn = root.querySelector<HTMLButtonElement>('.notify-button button');

    expect(notifyBtn).toBeTruthy();
    expect(notifyBtn?.textContent).toContain('Notificar Alumnos');
    expect(notifyBtn?.disabled).toBe(false);
  });

  it('emits notify event when clicking [ Notificar Alumnos ] button', () => {
    fixture.componentRef.setInput('alerts', [mockAlerts[0]]);
    fixture.detectChanges();

    let notifiedAlert: Alert | undefined;
    component.notify.subscribe((al: Alert) => {
      notifiedAlert = al;
    });

    const root = fixture.nativeElement as HTMLElement;
    const notifyBtn = root.querySelector<HTMLButtonElement>('.notify-button button');
    notifyBtn?.click();

    expect(notifiedAlert).toEqual(mockAlerts[0]);
  });

  it('renders disabled button with "Notificación enviada el dd/MM/yyyy a las HH:mm" when notifiedAt is present (BDD Escenario 1 & 2)', () => {
    const notifiedAlert: Alert = {
      ...mockAlerts[0],
      notifiedAt: '2026-10-17T14:30:00Z',
      notifiedBy: 'prof-1',
    };

    fixture.componentRef.setInput('alerts', [notifiedAlert]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const notifiedBtn = root.querySelector<HTMLButtonElement>('.notified-button button');

    expect(notifiedBtn).toBeTruthy();
    expect(notifiedBtn?.disabled).toBe(true);
    expect(notifiedBtn?.textContent).toContain('Notificación enviada el');
    expect(notifiedBtn?.textContent).toContain('a las');
    // Ensure the enabled "Notificar Alumnos" button is NOT rendered
    expect(root.querySelector('.notify-button')).toBeNull();
  });

  it('preserves disabled state after reload when alert is already notified (BDD Escenario 2)', () => {
    // Initial render before reload: already notified alert
    const reloadedAlert: Alert = {
      ...mockAlerts[0],
      notifiedAt: '2026-10-16T18:00:00Z',
    };

    fixture.componentRef.setInput('alerts', [reloadedAlert]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const notifiedBtn = root.querySelector<HTMLButtonElement>('.notified-button button');

    expect(notifiedBtn?.disabled).toBe(true);
    expect(root.querySelector('.notify-button button')).toBeNull();
  });
});
