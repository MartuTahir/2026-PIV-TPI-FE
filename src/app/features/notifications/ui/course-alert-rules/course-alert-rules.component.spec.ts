import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  const loadFailure = signal<unknown>(undefined);
  let reloadSpy = vi.fn();
  let upsertRuleSpy = vi.fn();
  let triggerAlertSpy = vi.fn();
  let toastSpy = {
    show: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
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
    loadFailure.set(undefined);
    reloadSpy = vi.fn();
    upsertRuleSpy = vi.fn().mockReturnValue(of(mockRule));
    triggerAlertSpy = vi.fn().mockReturnValue(of(mockNotification));
    toastSpy = {
      show: vi.fn(),
      success: vi.fn(),
      error: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [CourseAlertRulesComponent],
      providers: [
        provideSpanishI18n(),
        { provide: ToastService, useValue: toastSpy },
        {
          provide: CourseAlertsService,
          useValue: {
            // Like an Angular resource: reading the value of one that failed throws.
            createRulesResource: (): {
              value: () => CourseAlertRuleView[] | undefined;
              hasValue: () => boolean;
              isLoading: () => boolean;
              error: () => unknown;
              reload: () => void;
            } => ({
              value: (): CourseAlertRuleView[] | undefined => {
                if (loadFailure()) throw new Error('The resource is in error');
                return rules();
              },
              hasValue: (): boolean => !loadFailure() && rules() !== undefined,
              isLoading: (): boolean => false,
              error: loadFailure,
              reload: (): void => {
                reloadSpy();
              },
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

  it('shows the load error instead of breaking when the rules cannot be read', async () => {
    loadFailure.set(new Error('down'));
    await create(true);

    expect(host().querySelector('generic-callout')).not.toBeNull();
    expect(host().querySelector('form')).toBeNull();
    expect(component.inactivityRule()).toBeNull();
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

  it('tells an out-of-range value on its own field and does not send the request', async () => {
    await create(true);

    component.thresholdDays.set('999');
    component.onSaveRule();
    fixture.detectChanges();

    expect(upsertRuleSpy).not.toHaveBeenCalled();
    expect(toastSpy.error).not.toHaveBeenCalled();
    expect(component.thresholdDaysError()).toBe('notifications.courseAlerts.thresholdDaysError');
    expect(component.thresholdPercentError()).toBe('');
    expect(host().textContent).toContain('Ingresá una cantidad de días entre 1 y 90.');

    component.thresholdDays.set('30');
    fixture.detectChanges();
    expect(component.thresholdDaysError()).toBe('');
  });

  it('names each threshold field with its visible label', async () => {
    await create(true);

    const labels = [...host().querySelectorAll('generic-input label')].map(label =>
      label.textContent?.trim(),
    );
    expect(labels.some(label => label?.includes('Días de inactividad'))).toBe(true);
    expect(labels.some(label => label?.includes('Porcentaje mínimo de alumnos'))).toBe(true);
  });

  it('only swaps the label of a busy button', async () => {
    triggerAlertSpy.mockReturnValue(new Observable<UserNotification>());
    await create(true);

    component.onTriggerAlert();
    fixture.detectChanges();

    expect(host().textContent).toContain('Evaluando...');
    expect(host().querySelector('.rules-actions generic-spinner')).toBeNull();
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
