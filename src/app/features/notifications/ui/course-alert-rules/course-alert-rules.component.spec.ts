import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import type { CourseAlertRuleView } from '../../data-access/models/course-alerts.model';
import type { UserNotification } from '../../data-access/models/notification.model';
import { CourseAlertsService } from '../../data-access/services/course-alerts.service';
import { CourseAlertRulesComponent } from './course-alert-rules.component';

const mockRule: CourseAlertRuleView = {
  id: 'rule-1',
  course_id: 'course-1',
  rule_type: 'INACTIVITY',
  threshold_days: 14,
  threshold_percent: 25,
  enabled: true,
  notify_channels: 'IN_APP,TELEGRAM',
  updated_at: '2026-10-19T10:00:00Z',
  updated_by: 'docente-1',
};

const mockNotification: UserNotification = {
  id: 'notif-1',
  userId: 'user-1',
  title: 'Alerta de inactividad',
  body: 'El 25% de los alumnos están inactivos.',
  isRead: false,
  createdAt: '2026-10-19T10:00:00Z',
  targetUrl: null,
};

describe('CourseAlertRulesComponent', () => {
  let fixture: ComponentFixture<CourseAlertRulesComponent>;
  let component: CourseAlertRulesComponent;
  const rules = signal<CourseAlertRuleView[] | undefined>([mockRule]);
  let reloadSpy: jasmine.Spy;
  let upsertRuleSpy: jasmine.Spy;
  let triggerAlertSpy: jasmine.Spy;
  let toastSpy: {
    show: jasmine.Spy;
    success: jasmine.Spy;
    error: jasmine.Spy;
  };

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function create(canConfigure: boolean): Promise<void> {
    fixture = TestBed.createComponent(CourseAlertRulesComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'course-1');
    fixture.componentRef.setInput('canConfigure', canConfigure);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    rules.set([mockRule]);
    reloadSpy = jasmine.createSpy('reload');
    upsertRuleSpy = jasmine.createSpy('upsertRule').and.returnValue(of(mockRule));
    triggerAlertSpy = jasmine
      .createSpy('triggerInactivityAlert')
      .and.returnValue(of(mockNotification));
    toastSpy = {
      show: jasmine.createSpy('show'),
      success: jasmine.createSpy('success'),
      error: jasmine.createSpy('error'),
    };

    await TestBed.configureTestingModule({
      imports: [CourseAlertRulesComponent],
      providers: [
        provideSpanishI18n(),
        { provide: ToastService, useValue: toastSpy },
        {
          provide: CourseAlertsService,
          useValue: {
            createRulesResource: (): {
              value: typeof rules;
              isLoading: () => boolean;
              error: () => undefined;
              reload: jasmine.Spy;
            } => ({
              value: rules,
              isLoading: (): boolean => false,
              error: (): undefined => undefined,
              reload: reloadSpy,
            }),
            upsertRule: upsertRuleSpy,
            triggerInactivityAlert: triggerAlertSpy,
          },
        },
      ],
    }).compileComponents();
  });

  it('initializes form fields with values from the resource', async () => {
    await create(true);

    expect(component.enabled()).toBe(true);
    expect(component.thresholdDays()).toBe('14');
    expect(component.thresholdPercent()).toBe('25');
    expect(host().textContent).toContain('Alertas Tempranas de Inactividad');
    expect(host().textContent).toContain('Activa');
  });

  it('saves alert rule when clicking save button', async () => {
    await create(true);

    component.thresholdDays.set('20');
    component.thresholdPercent.set('30');
    component.onSaveRule();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(upsertRuleSpy).toHaveBeenCalledWith('course-1', {
      rule_type: 'INACTIVITY',
      threshold_days: 20,
      threshold_percent: 30,
      enabled: true,
      notify_channels: 'IN_APP,TELEGRAM',
    });
    expect(toastSpy.success).toHaveBeenCalledWith('Regla de alerta guardada con éxito.');
    expect(reloadSpy).toHaveBeenCalled();
  });

  it('triggers manual inactivity evaluation and notifies via toast', async () => {
    await create(true);

    component.onTriggerAlert();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(triggerAlertSpy).toHaveBeenCalledWith('course-1');
    expect(toastSpy.success).toHaveBeenCalledWith(
      'Alerta generada en tu campanita de notificaciones.',
    );
  });

  it('validates invalid threshold ranges and does not send request', async () => {
    await create(true);

    component.thresholdDays.set('999');
    component.onSaveRule();

    expect(upsertRuleSpy).not.toHaveBeenCalled();
    expect(toastSpy.error).toHaveBeenCalled();
  });

  it('disables controls and hides save buttons when canConfigure is false', async () => {
    await create(false);

    const buttons = [...host().querySelectorAll('generic-button')];
    const saveBtn = buttons.find(b => b.textContent?.includes('Guardar regla'));
    const triggerBtn = buttons.find(b => b.textContent?.includes('Probar alerta ahora'));

    expect(saveBtn).toBeUndefined();
    expect(triggerBtn).toBeUndefined();
  });
});
