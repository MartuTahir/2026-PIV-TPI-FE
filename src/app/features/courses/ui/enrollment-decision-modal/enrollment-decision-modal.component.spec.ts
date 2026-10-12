import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EnrollmentDecisionModalComponent } from './enrollment-decision-modal.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('EnrollmentDecisionModalComponent', () => {
  let fixture: ComponentFixture<EnrollmentDecisionModalComponent>;
  let component: EnrollmentDecisionModalComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [EnrollmentDecisionModalComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(EnrollmentDecisionModalComponent);
    component = fixture.componentInstance;
  });

  function setMode(mode: 'approve' | 'reject' | 'withdraw'): void {
    fixture.componentRef.setInput('mode', mode);
    fixture.detectChanges();
  }

  it('labels the withdrawal decision', () => {
    setMode('withdraw');

    expect(component.title()).toBe('Dar de baja la matrícula');
    expect(component.confirmLabel()).toBe('Dar de baja');
  });

  it('keeps the approve and reject labels', () => {
    setMode('approve');
    expect(component.confirmLabel()).toBe('Aprobar');

    setMode('reject');
    expect(component.confirmLabel()).toBe('Rechazar');
  });

  it('does not emit a withdrawal without a reason', () => {
    setMode('withdraw');
    let emitted: string | undefined;
    component.confirmed.subscribe(reason => (emitted = reason));

    component.reason.set('   ');
    component.submit(new SubmitEvent('submit'));

    expect(emitted).toBeUndefined();
    expect(component.reasonError()).toBe('El motivo es obligatorio.');
  });

  it('emits the trimmed reason of a withdrawal', () => {
    setMode('withdraw');
    let emitted: string | undefined;
    component.confirmed.subscribe(reason => (emitted = reason));

    component.reason.set('  Abandono de la cursada  ');
    component.submit(new SubmitEvent('submit'));

    expect(emitted).toBe('Abandono de la cursada');
  });
});
