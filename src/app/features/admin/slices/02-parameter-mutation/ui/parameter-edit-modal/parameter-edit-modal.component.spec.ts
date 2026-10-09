import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  ParameterToEdit,
  UpdateParameterPayload,
} from '../../data-access/parameter-mutation.models';
import { ParameterEditModalComponent } from './parameter-edit-modal.component';

/**
 * Drives the modal through its rendered template (visual inputs, form submit and
 * buttons), the way an admin uses it, instead of setting its signals by hand.
 */
describe('ParameterEditModalComponent', () => {
  let fixture: ComponentFixture<ParameterEditModalComponent>;
  let host: HTMLElement;
  let confirmed: UpdateParameterPayload[];
  let cancelledCount: number;

  const sampleParameter: ParameterToEdit = { key: 'PAR-13', value: 3, version: 1 };
  /** PAR-01 as PostgreSQL jsonb returns it: keys sorted by length, then alphabetically. */
  const jsonbOrderedPar01: ParameterToEdit = {
    key: 'PAR-01',
    value: { easy: 100, hard: 500, medium: 250 },
    version: 1,
  };
  const validReason = 'Ajuste acordado en la reunión de sprint';

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ParameterEditModalComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(ParameterEditModalComponent);
    fixture.componentRef.setInput('parameter', sampleParameter);
    fixture.detectChanges();
    host = fixture.nativeElement as HTMLElement;

    confirmed = [];
    cancelledCount = 0;
    fixture.componentInstance.confirmed.subscribe(payload => confirmed.push(payload));
    fixture.componentInstance.cancelled.subscribe(() => cancelledCount++);
  });

  function openParameter(parameter: ParameterToEdit): void {
    fixture.componentRef.setInput('parameter', parameter);
    fixture.detectChanges();
  }

  function scalarField(): HTMLInputElement {
    const field = host.querySelector<HTMLInputElement>('input[aria-label="Nuevo valor numérico"]');
    if (!field) throw new Error('Numeric scalar input not rendered');
    return field;
  }

  function objectField(key: string): HTMLInputElement {
    const field = host.querySelector<HTMLInputElement>(`#field-${key}`);
    if (!field) throw new Error(`Field "${key}" not rendered`);
    return field;
  }

  function objectFieldLabels(): string[] {
    return Array.from(host.querySelectorAll('.object-fields-grid .field-label'), label =>
      (label.textContent ?? '').trim(),
    );
  }

  function reasonField(): HTMLTextAreaElement {
    return host.querySelectorAll('textarea')[0];
  }

  function typeInto(field: HTMLInputElement | HTMLTextAreaElement, text: string): void {
    field.value = text;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submitForm(): void {
    host.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  }

  function renderedErrors(): string[] {
    return Array.from(
      host.querySelectorAll('.tpi-err, .error, .field-error-msg'),
      el => el.textContent?.trim() ?? '',
    );
  }

  function buttonWithText(text: string): HTMLButtonElement {
    const button = Array.from(host.querySelectorAll('button')).find(
      candidate => candidate.textContent?.trim() === text,
    );
    if (!button) throw new Error(`Button "${text}" not rendered`);
    return button;
  }

  it('opens with the current value preloaded in the numeric field', () => {
    expect(scalarField().value).toBe('3');
  });

  it('offers no JSON editor: only the reason textarea is rendered', () => {
    expect(host.querySelectorAll('textarea').length).toBe(1);
    expect(host.querySelector('details')).toBeNull();
    expect(host.textContent).not.toContain('JSON');
  });

  it('lists an object parameter in label order, not in the order jsonb returned it', () => {
    openParameter(jsonbOrderedPar01);

    expect(objectFieldLabels()).toEqual(['Fácil', 'Medio', 'Difícil']);
  });

  it('shows the unit of the parameter next to each object field', () => {
    openParameter(jsonbOrderedPar01);

    const units = Array.from(host.querySelectorAll('.unit-badge'), el => el.textContent?.trim());
    expect(units).toEqual(['XP', 'XP', 'XP']);
  });

  it('shows no validation errors before the first submit attempt', () => {
    expect(renderedErrors()).toEqual([]);
  });

  it('saves the untouched current value when only the reason is written', () => {
    typeInto(reasonField(), validReason);

    submitForm();

    expect(confirmed).toEqual([{ value: 3, reason: validReason }]);
  });

  it('emits the edited number as a number, never as a quoted string', () => {
    openParameter({ key: 'PAR-04', value: 15, version: 1 });
    typeInto(scalarField(), '16');
    typeInto(reasonField(), `  ${validReason}  `);

    submitForm();

    expect(confirmed).toEqual([{ value: 16, reason: validReason }]);
    expect(typeof confirmed[0].value).toBe('number');
  });

  it('emits an object with numeric values when one field is edited', () => {
    openParameter(jsonbOrderedPar01);
    typeInto(objectField('medium'), '300');
    typeInto(reasonField(), validReason);

    submitForm();

    expect(confirmed).toEqual([
      { value: { easy: 100, hard: 500, medium: 300 }, reason: validReason },
    ]);
  });

  it('asks the admin to fill every field when an object field is cleared', () => {
    openParameter(jsonbOrderedPar01);
    typeInto(objectField('easy'), '');
    typeInto(reasonField(), validReason);

    submitForm();

    expect(renderedErrors()).toContain('Completá todos los campos con un número.');
    expect(confirmed).toEqual([]);
  });

  it('shows the required-value error when the admin clears the number', () => {
    typeInto(scalarField(), '');
    typeInto(reasonField(), validReason);

    submitForm();

    expect(renderedErrors()).toContain('El valor es obligatorio.');
    expect(confirmed).toEqual([]);
  });

  it('shows the minimum-length error when the reason is too short', () => {
    typeInto(reasonField(), 'short');

    submitForm();

    expect(renderedErrors()).toContain('El motivo debe tener al menos 10 caracteres.');
    expect(confirmed).toEqual([]);
  });

  it('shows the range error when the value breaks the rule of its key (PAR-18)', () => {
    openParameter({ key: 'PAR-18', value: 5, version: 1 });
    typeInto(scalarField(), '-3');
    typeInto(reasonField(), validReason);

    submitForm();

    expect(renderedErrors().some(error => error.includes('entero mayor a 0'))).toBe(true);
    expect(confirmed).toEqual([]);
  });

  it('emits the chosen option of PAR-15 as plain text', () => {
    openParameter({ key: 'PAR-15', value: 'mensual', version: 1 });
    const select = host.querySelector<HTMLSelectElement>('#par15-select');
    if (!select) throw new Error('PAR-15 select not rendered');
    select.value = 'anual';
    select.dispatchEvent(new Event('change'));
    typeInto(reasonField(), validReason);

    submitForm();

    expect(confirmed).toEqual([{ value: 'anual', reason: validReason }]);
  });

  it('does not emit again while a submit is already in flight', () => {
    typeInto(reasonField(), validReason);
    fixture.componentRef.setInput('submitting', true);
    fixture.detectChanges();

    submitForm();

    expect(confirmed).toEqual([]);
  });

  it('emits cancelled when the admin clicks the Cancelar button', () => {
    buttonWithText('Cancelar').click();

    expect(cancelledCount).toBe(1);
  });

  it('starts over when the same modal instance receives another parameter', () => {
    typeInto(reasonField(), 'short');
    submitForm();
    expect(renderedErrors()).not.toEqual([]);

    openParameter({ key: 'PAR-15', value: 'mensual', version: 2 });

    expect(fixture.componentInstance.draftValue()).toBe('mensual');
    expect(reasonField().value).toBe('');
    expect(renderedErrors()).toEqual([]);
  });
});
