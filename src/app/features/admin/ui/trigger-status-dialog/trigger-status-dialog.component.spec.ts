import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NotificationTrigger } from '../../data-access/notification-trigger.models';
import { TriggerStatusDialogComponent } from './trigger-status-dialog.component';

describe('TriggerStatusDialogComponent', () => {
  let component: TriggerStatusDialogComponent;
  let fixture: ComponentFixture<TriggerStatusDialogComponent>;
  let compiled: HTMLElement;

  const normalActiveTrigger: NotificationTrigger = {
    triggerId: 'DESAFIO_VENCIDO',
    triggerName: 'Aviso de Desafío Vencido',
    templateId: 'TPL_DESAFIO',
    status: 'ACTIVO',
    channel: 'IN_APP',
    systemRequired: false,
  };

  const mandatoryActiveTrigger: NotificationTrigger = {
    triggerId: 'VENCIMIENTO_CONSERVACION',
    triggerName: 'Vencimiento Legal y Conservación',
    templateId: 'TPL_LEGAL',
    status: 'ACTIVO',
    channel: 'IN_APP',
    systemRequired: true,
  };

  const normalInactiveTrigger: NotificationTrigger = {
    triggerId: 'RANKING_ALERTA',
    triggerName: 'Alerta Ranking',
    templateId: 'TPL_RANKING',
    status: 'INACTIVO',
    channel: 'IN_APP',
    systemRequired: false,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TriggerStatusDialogComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TriggerStatusDialogComponent);
    component = fixture.componentInstance;
  });

  describe('Normal active trigger deactivation', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('trigger', normalActiveTrigger);
      fixture.detectChanges();
      compiled = fixture.nativeElement as HTMLElement;
    });

    it('displays deactivation title and target status INACTIVO', () => {
      expect(component.isDeactivating()).toBe(true);
      expect(component.targetStatus()).toBe('INACTIVO');
      expect(compiled.querySelector('.modal-title')?.textContent).toContain('Pausar Disparador');
    });

    it('blocks submission when modificationReason is empty or whitespace', () => {
      let confirmedEmitted = false;
      component.confirmed.subscribe(() => (confirmedEmitted = true));

      component.form.controls.modificationReason.setValue('   ');
      component.onConfirm();

      expect(component.form.invalid).toBe(true);
      expect(confirmedEmitted).toBe(false);
    });

    it('emits confirmed with trimmed reason on valid submission', () => {
      let emittedReason = '';
      component.confirmed.subscribe(reason => (emittedReason = reason));

      component.form.controls.modificationReason.setValue(' Revisión pedagógica del aviso ');
      component.onConfirm();

      expect(emittedReason).toBe('Revisión pedagógica del aviso');
    });

    it('emits cancelled on cancel click', () => {
      let cancelledEmitted = false;
      component.cancelled.subscribe(() => (cancelledEmitted = true));

      component.onCancel();
      expect(cancelledEmitted).toBe(true);
    });
  });

  describe('Mandatory trigger protection (systemRequired = true)', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('trigger', mandatoryActiveTrigger);
      fixture.detectChanges();
      compiled = fixture.nativeElement as HTMLElement;
    });

    it('identifies systemRequired deactivation as blocked', () => {
      expect(component.isBlockedBySystem()).toBe(true);
      const callout = compiled.querySelector('.warning-callout');
      expect(callout).not.toBeNull();
      expect(callout?.textContent).toContain('obligatorio por política del sistema');
    });

    it('prevents confirmation emission when blocked by system', () => {
      let confirmedEmitted = false;
      component.confirmed.subscribe(() => (confirmedEmitted = true));

      component.form.controls.modificationReason.setValue('Intento de desactivar');
      component.onConfirm();

      expect(confirmedEmitted).toBe(false);
    });
  });

  describe('Inactive trigger activation', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('trigger', normalInactiveTrigger);
      fixture.detectChanges();
      compiled = fixture.nativeElement as HTMLElement;
    });

    it('displays activation title and target status ACTIVO', () => {
      expect(component.isDeactivating()).toBe(false);
      expect(component.targetStatus()).toBe('ACTIVO');
      expect(compiled.querySelector('.modal-title')?.textContent).toContain('Activar Disparador');
    });
  });
});
