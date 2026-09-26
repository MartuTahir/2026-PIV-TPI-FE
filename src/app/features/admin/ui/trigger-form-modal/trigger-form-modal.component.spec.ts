import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import {
  CreateNotificationTriggerRequest,
  NotificationTrigger,
  UpdateNotificationTriggerRequest,
} from '../../data-access/notification-trigger.models';
import { NotificationTriggerService } from '../../data-access/notification-trigger.service';
import { TriggerFormModalComponent } from './trigger-form-modal.component';

class NotificationTriggerServiceStub {
  createPayload: CreateNotificationTriggerRequest | null = null;
  updateId = '';
  updatePayload: UpdateNotificationTriggerRequest | null = null;
  shouldFail = false;
  failureMessage = 'El identificador de disparador ya existe.';

  createTrigger(payload: CreateNotificationTriggerRequest): Observable<NotificationTrigger> {
    this.createPayload = payload;
    if (this.shouldFail) {
      return throwError(() => ({
        error: { message: this.failureMessage },
        status: 409,
      }));
    }
    return of({
      ...payload,
      systemRequired: false,
    });
  }

  updateTrigger(
    triggerId: string,
    payload: UpdateNotificationTriggerRequest,
  ): Observable<NotificationTrigger> {
    this.updateId = triggerId;
    this.updatePayload = payload;
    if (this.shouldFail) {
      return throwError(() => ({
        error: { message: this.failureMessage },
        status: 400,
      }));
    }
    return of({
      triggerId,
      triggerName: payload.triggerName ?? '',
      templateId: payload.templateId ?? '',
      status: payload.status ?? 'ACTIVO',
      channel: payload.channel ?? 'IN_APP',
      systemRequired: false,
    });
  }
}

describe('TriggerFormModalComponent', () => {
  let component: TriggerFormModalComponent;
  let fixture: ComponentFixture<TriggerFormModalComponent>;
  let compiled: HTMLElement;
  let serviceStub: NotificationTriggerServiceStub;

  beforeEach(async () => {
    serviceStub = new NotificationTriggerServiceStub();

    await TestBed.configureTestingModule({
      imports: [TriggerFormModalComponent],
      providers: [
        { provide: NotificationTriggerService, useValue: serviceStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TriggerFormModalComponent);
    component = fixture.componentInstance;
  });

  describe('CREATE mode', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('mode', 'create');
      fixture.componentRef.setInput('trigger', null);
      fixture.detectChanges();
      compiled = fixture.nativeElement as HTMLElement;
    });

    it('initializes form with enabled triggerId and default status/channel', () => {
      expect(component.form.controls.triggerId.enabled).toBe(true);
      expect(component.form.controls.status.value).toBe('ACTIVO');
      expect(component.form.controls.channel.value).toBe('IN_APP');
    });

    it('blocks submission when mandatory fields are missing and marks them as touched', () => {
      component.onSubmit();

      expect(component.form.invalid).toBe(true);
      expect(component.form.controls.triggerId.touched).toBe(true);
      expect(component.form.controls.triggerName.touched).toBe(true);
      expect(component.form.controls.modificationReason.touched).toBe(true);
      expect(serviceStub.createPayload).toBeNull();
    });

    it('rejects triggerId that does not comply with UPPER_SNAKE_CASE', () => {
      component.form.controls.triggerId.setValue('desafio nuevo');
      expect(component.form.controls.triggerId.hasError('pattern')).toBe(true);

      component.form.controls.triggerId.setValue('DESAFIO-NUEVO');
      expect(component.form.controls.triggerId.hasError('pattern')).toBe(true);

      component.form.controls.triggerId.setValue('DESAFIO_RECORDATORIO_24H');
      expect(component.form.controls.triggerId.hasError('pattern')).toBe(false);
    });

    it('rejects whitespace-only values in name, template and reason', () => {
      component.form.controls.triggerName.setValue('   ');
      component.form.controls.templateId.setValue('   ');
      component.form.controls.modificationReason.setValue('   ');

      expect(component.form.controls.triggerName.hasError('pattern')).toBe(true);
      expect(component.form.controls.templateId.hasError('pattern')).toBe(true);
      expect(component.form.controls.modificationReason.hasError('pattern')).toBe(true);
    });

    it('submits valid CREATE form, trims strings, and emits saved output', () => {
      let savedEmitted = false;
      component.saved.subscribe(() => (savedEmitted = true));

      component.form.setValue({
        triggerId: 'DESAFIO_EXPIRADO',
        triggerName: ' Aviso de vencimiento ',
        templateId: ' TPL_EXPIRA ',
        status: 'ACTIVO',
        channel: 'IN_APP',
        modificationReason: ' Alta inicial institucional ',
      });

      component.onSubmit();

      expect(serviceStub.createPayload).toEqual({
        triggerId: 'DESAFIO_EXPIRADO',
        triggerName: 'Aviso de vencimiento',
        templateId: 'TPL_EXPIRA',
        status: 'ACTIVO',
        channel: 'IN_APP',
        modificationReason: 'Alta inicial institucional',
      });
      expect(savedEmitted).toBe(true);
    });

    it('handles backend error gracefully without clearing form inputs', () => {
      serviceStub.shouldFail = true;

      component.form.setValue({
        triggerId: 'DUPLICATE_TRIGGER',
        triggerName: 'Trigger Duplicado',
        templateId: 'TPL_DUP',
        status: 'ACTIVO',
        channel: 'IN_APP',
        modificationReason: 'Motivo prueba',
      });

      component.onSubmit();

      expect(component.errorMessage()).toBe('El identificador de disparador ya existe.');
      expect(component.isSubmitting()).toBe(false);
      // Ensure form values are preserved
      expect(component.form.controls.triggerName.value).toBe('Trigger Duplicado');
    });
  });

  describe('EDIT mode', () => {
    const existingTrigger: NotificationTrigger = {
      triggerId: 'CURSO_PUBLICADO',
      triggerName: 'Nuevo Curso Disponible',
      templateId: 'TPL_CURSO_V1',
      status: 'ACTIVO',
      channel: 'IN_APP',
      systemRequired: false,
    };

    beforeEach(() => {
      fixture.componentRef.setInput('mode', 'edit');
      fixture.componentRef.setInput('trigger', existingTrigger);
      fixture.detectChanges();
      compiled = fixture.nativeElement as HTMLElement;
    });

    it('initializes form with existing values and disables triggerId', () => {
      expect(component.form.controls.triggerId.disabled).toBe(true);
      expect(component.form.controls.triggerId.value).toBe('CURSO_PUBLICADO');
      expect(component.form.controls.triggerName.value).toBe('Nuevo Curso Disponible');
      expect(component.form.controls.templateId.value).toBe('TPL_CURSO_V1');
      expect(component.form.controls.status.value).toBe('ACTIVO');
    });

    it('submits valid PATCH request without mutating triggerId and emits saved', () => {
      let savedEmitted = false;
      component.saved.subscribe(() => (savedEmitted = true));

      component.form.controls.triggerName.setValue('Curso Disponible Editado');
      component.form.controls.templateId.setValue('TPL_CURSO_V2');
      component.form.controls.modificationReason.setValue('Cambio de plantilla para versión 2');

      component.onSubmit();

      expect(serviceStub.updateId).toBe('CURSO_PUBLICADO');
      expect(serviceStub.updatePayload).toEqual({
        triggerName: 'Curso Disponible Editado',
        templateId: 'TPL_CURSO_V2',
        status: 'ACTIVO',
        channel: 'IN_APP',
        modificationReason: 'Cambio de plantilla para versión 2',
      });
      expect(savedEmitted).toBe(true);
    });

    it('emits cancelled output on cancel click', () => {
      let cancelledEmitted = false;
      component.cancelled.subscribe(() => (cancelledEmitted = true));

      component.onCancel();
      expect(cancelledEmitted).toBe(true);
    });
  });
});
