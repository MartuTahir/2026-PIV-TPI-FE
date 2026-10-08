import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  ParameterToEdit,
  UpdateParameterPayload,
} from '../../data-access/parameter-mutation.models';
import { ParameterEditModalComponent } from './parameter-edit-modal.component';

/**
 * Drives the modal through its rendered template (textareas, form submit and
 * buttons), the way an admin uses it, instead of setting its signals by hand.
 */
describe('ParameterEditModalComponent', () => {
  let fixture: ComponentFixture<ParameterEditModalComponent>;
  let host: HTMLElement;
  let confirmed: UpdateParameterPayload[];
  let cancelledCount: number;

  const sampleParameter: ParameterToEdit = { key: 'PAR-13', value: 3, version: 1 };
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

  function valueField(): HTMLTextAreaElement {
    return host.querySelectorAll('textarea')[0];
  }

  function reasonField(): HTMLTextAreaElement {
    return host.querySelectorAll('textarea')[1];
  }

  function type(field: HTMLTextAreaElement, text: string): void {
    field.value = text;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submitForm(): void {
    host.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  }

  function renderedErrors(): string[] {
    return Array.from(host.querySelectorAll('.tpi-err'), el => el.textContent?.trim() ?? '');
  }

  function buttonWithText(text: string): HTMLButtonElement {
    const button = Array.from(host.querySelectorAll('button')).find(
      candidate => candidate.textContent?.trim() === text,
    );
    if (!button) throw new Error(`Button "${text}" not rendered`);
    return button;
  }

  it('opens with the current value preloaded in the value field', () => {
    expect(valueField().value).toBe('3');
  });

  it('opens with a composite value preloaded as pretty-printed JSON', () => {
    fixture.componentRef.setInput('parameter', {
      key: 'PAR-01',
      value: { easy: 100, hard: 500 },
      version: 4,
    });
    fixture.detectChanges();

    expect(valueField().value).toBe('{\n  "easy": 100,\n  "hard": 500\n}');
  });

  it('shows no validation errors before the first submit attempt', () => {
    expect(renderedErrors()).toEqual([]);
  });

  it('saves the untouched current value when only the reason is written', () => {
    type(reasonField(), validReason);

    submitForm();

    expect(confirmed).toEqual([{ value: 3, reason: validReason }]);
  });

  it('emits the edited value and the trimmed reason on a valid submit', () => {
    type(valueField(), '4');
    type(reasonField(), `  ${validReason}  `);

    submitForm();

    expect(confirmed).toEqual([{ value: 4, reason: validReason }]);
  });

  it('shows the required-value error when the admin clears the value', () => {
    type(valueField(), '   ');
    type(reasonField(), validReason);

    submitForm();

    expect(renderedErrors()).toContain('El valor es obligatorio.');
    expect(confirmed).toEqual([]);
  });

  it('shows the minimum-length error when the reason is too short', () => {
    type(reasonField(), 'short');

    submitForm();

    expect(renderedErrors()).toContain('El motivo debe tener al menos 10 caracteres.');
    expect(confirmed).toEqual([]);
  });

  it('shows the JSON error when the value is not valid JSON', () => {
    type(valueField(), '{not json}');
    type(reasonField(), validReason);

    submitForm();

    expect(renderedErrors().some(error => error.includes('JSON válido'))).toBe(true);
    expect(confirmed).toEqual([]);
  });

  it('shows the range error when the value breaks the rule of its key (PAR-18)', () => {
    fixture.componentRef.setInput('parameter', { key: 'PAR-18', value: 5, version: 1 });
    fixture.detectChanges();
    type(valueField(), '-3');
    type(reasonField(), validReason);

    submitForm();

    expect(renderedErrors().some(error => error.includes('entero mayor a 0'))).toBe(true);
    expect(confirmed).toEqual([]);
  });

  it('does not emit again while a submit is already in flight', () => {
    type(reasonField(), validReason);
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
    type(reasonField(), 'short');
    submitForm();
    expect(renderedErrors()).not.toEqual([]);

    fixture.componentRef.setInput('parameter', { key: 'PAR-15', value: 'mensual', version: 2 });
    fixture.detectChanges();

    expect(valueField().value).toBe('"mensual"');
    expect(reasonField().value).toBe('');
    expect(renderedErrors()).toEqual([]);
  });
});
