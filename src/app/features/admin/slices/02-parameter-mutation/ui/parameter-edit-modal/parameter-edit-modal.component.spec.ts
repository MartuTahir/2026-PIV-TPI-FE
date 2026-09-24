import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  ParameterToEdit,
  UpdateParameterPayload,
} from '../../data-access/parameter-mutation.models';
import { ParameterEditModalComponent } from './parameter-edit-modal.component';

describe('ParameterEditModalComponent', () => {
  let component: ParameterEditModalComponent;
  let fixture: ComponentFixture<ParameterEditModalComponent>;

  const sampleParameter: ParameterToEdit = { key: 'PAR-13', value: 3, version: 1 };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ParameterEditModalComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(ParameterEditModalComponent);
    fixture.componentRef.setInput('parameter', sampleParameter);
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  it('does not confirm when the value field is empty', () => {
    let emitted = false;
    component.confirmed.subscribe(() => (emitted = true));

    component.submit(new Event('submit') as SubmitEvent);

    expect(emitted).toBe(false);
    expect(component.valueError()).toBe('El valor es obligatorio.');
  });

  it('does not confirm when the reason is shorter than the minimum length', () => {
    component.rawValue.set('5');
    component.reason.set('short');

    component.submit(new Event('submit') as SubmitEvent);

    expect(component.reasonError()).toBe('El motivo debe tener al menos 10 caracteres.');
  });

  it('does not confirm when the value is not valid JSON', () => {
    component.rawValue.set('{not json}');
    component.reason.set('Ajuste acordado en la reunión de sprint');

    component.submit(new Event('submit') as SubmitEvent);

    expect(component.valueError()).toContain('JSON válido');
  });

  it('does not confirm when the value breaks the range rule for its key (PAR-18, positive integer)', () => {
    fixture.componentRef.setInput('parameter', { key: 'PAR-18', value: 5, version: 1 });
    component.rawValue.set('-3');
    component.reason.set('Ajuste acordado en la reunión de sprint');

    component.submit(new Event('submit') as SubmitEvent);

    expect(component.valueError()).toContain('entero mayor a 0');
  });

  it('emits the parsed value and the trimmed reason on a valid submit', () => {
    let payload: UpdateParameterPayload | undefined;
    component.confirmed.subscribe(value => (payload = value));
    component.rawValue.set('5');
    component.reason.set('  Ajuste acordado en la reunión de sprint  ');

    component.submit(new Event('submit') as SubmitEvent);

    expect(payload).toEqual({ value: 5, reason: 'Ajuste acordado en la reunión de sprint' });
  });

  it('emits cancelled when the admin dismisses the modal', () => {
    let cancelled = false;
    component.cancelled.subscribe(() => (cancelled = true));

    component.cancelled.emit();

    expect(cancelled).toBe(true);
  });

  it('shows no validation errors before the first submit attempt', () => {
    expect(component.valueError()).toBe('');
    expect(component.reasonError()).toBe('');
  });
});
