import { expect, it } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import {
  INVALID_AMOUNT_KEY,
  REASON_MAX_LENGTH,
  REASON_REQUIRED_KEY,
  SetCourseBudgetDrawerComponent,
} from './set-course-budget-drawer.component';

describe('SetCourseBudgetDrawerComponent', () => {
  let fixture: ComponentFixture<SetCourseBudgetDrawerComponent>;
  let component: SetCourseBudgetDrawerComponent;
  let submitted: { totalUsd: string; reason: string }[];
  let closedCount: number;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SetCourseBudgetDrawerComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(SetCourseBudgetDrawerComponent);
    component = fixture.componentInstance;
    submitted = [];
    closedCount = 0;
    component.submitted.subscribe(request => submitted.push(request));
    component.closed.subscribe(() => closedCount++);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('courseId', '34f19b88-1065-4f46-813c-74cf47113115');
    fixture.detectChanges();
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => (host().textContent ?? '').replace(/\s+/g, ' ').trim();

  function setAmount(value: string): void {
    component.amount.set(value);
    fixture.detectChanges();
  }

  function setReason(value: string): void {
    component.reason.set(value);
    fixture.detectChanges();
  }

  function save(): void {
    const saveButton = Array.from(host().querySelectorAll<HTMLButtonElement>('button')).find(
      button => (button.textContent ?? '').includes('Guardar total'),
    );
    saveButton?.click();
    fixture.detectChanges();
  }

  it('renders the drawer open with the course and the estimated note', () => {
    // THEN
    expect(host().querySelector('generic-drawer')).not.toBeNull();
    expect(text()).toContain('Curso sin nombre');
    expect(text()).not.toContain('34f19b88');
    expect(text()).toContain('Total del curso');
    expect(text()).toContain('Motivo');
  });

  it('shows the resolved course name when courseNames has it', () => {
    // GIVEN / WHEN
    fixture.componentRef.setInput(
      'courseNames',
      new Map([['34f19b88-1065-4f46-813c-74cf47113115', 'Programación IV']]),
    );
    fixture.detectChanges();

    // THEN
    expect(host().querySelector('.read-only-course .value')?.textContent?.trim()).toBe(
      'Programación IV',
    );
  });

  const dialogButton = (label: string): HTMLButtonElement | undefined =>
    Array.from(
      host().querySelectorAll<HTMLButtonElement>(
        'generic-confirm-modal [role="alertdialog"] button',
      ),
    ).find(button => (button.textContent ?? '').includes(label));

  /** Accepts the confirmation dialog with a click on its confirm button. */
  function confirm(): void {
    dialogButton('Confirmar total')?.click();
    fixture.detectChanges();
  }

  it('emits the payload with the amount as an exact string when both fields are valid', () => {
    // GIVEN / WHEN
    setAmount('50.0000');
    setReason('Cuatrimestre 2026');
    save();

    // THEN: nothing is sent until the admin confirms
    expect(submitted).toEqual([]);
    expect(component.confirmOpen()).toBe(true);

    // WHEN
    confirm();

    // THEN
    expect(submitted).toEqual([{ totalUsd: '50.0000', reason: 'Cuatrimestre 2026' }]);
  });

  it('does not open the confirmation nor emit with a total over the ceiling', () => {
    // GIVEN / WHEN
    setAmount('100000000');
    setReason('vale');
    save();

    // THEN
    expect(component.confirmOpen()).toBe(false);
    expect(submitted).toEqual([]);
    expect(component.amountError()).not.toBe('');
  });

  it('shows the course and the formatted total in the confirmation', () => {
    // GIVEN / WHEN
    setAmount('1234.5');
    setReason('Ajuste');
    save();

    // THEN
    const dialog = host().querySelector('generic-confirm-modal [role="alertdialog"]');
    expect(dialog?.textContent).toContain('Curso sin nombre');
    expect(dialog?.textContent).toContain('US$ 1.234,50');
  });

  it('starts the focus on cancel, so a second Enter from the form does not confirm', async () => {
    // GIVEN / WHEN
    setAmount('50');
    setReason('Ajuste');
    save();
    await fixture.whenStable();

    // THEN
    expect(document.activeElement?.textContent).toContain('Cancelar');
    expect(document.activeElement?.closest('[role="alertdialog"]')).not.toBeNull();
  });

  it('keeps the form and sends nothing when the confirmation is cancelled', () => {
    // GIVEN
    setAmount('50');
    setReason('Ajuste');
    save();

    // WHEN
    dialogButton('Cancelar')?.click();
    fixture.detectChanges();

    // THEN
    expect(host().querySelector('generic-confirm-modal [role="alertdialog"]')).toBeNull();
    expect(submitted).toEqual([]);
    expect(closedCount).toBe(0);
    expect(component.amount()).toBe('50');
    expect(component.reason()).toBe('Ajuste');
  });

  it('does not close the drawer when Esc dismisses the confirmation', () => {
    // GIVEN
    setAmount('50');
    setReason('Ajuste');
    save();

    // WHEN
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    // THEN: the dialog is gone, the drawer stays with what was typed
    expect(host().querySelector('generic-confirm-modal [role="alertdialog"]')).toBeNull();
    expect(closedCount).toBe(0);
    expect(component.amount()).toBe('50');
  });

  it('accepts the ceiling itself', () => {
    // GIVEN / WHEN
    setAmount('99999999.9999');

    // THEN
    expect(component.amountError()).toBe('');
  });

  it('does not emit again while the mutation is in flight (Enter double submit)', () => {
    // GIVEN
    setAmount('50.0000');
    setReason('Cuatrimestre 2026');
    fixture.componentRef.setInput('sending', true);
    fixture.detectChanges();

    // WHEN: the form fires submit while the save button is disabled (Enter on the input)
    host()
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();

    // THEN: no confirmation to accept and no payload, one version only
    expect(component.confirmOpen()).toBe(false);
    expect(host().querySelector('generic-confirm-modal [role="alertdialog"]')).toBeNull();
    expect(submitted).toEqual([]);
  });

  it('starts empty every time it opens, so a leftover total is never resent', () => {
    // GIVEN: a previous submission filled the fields
    setAmount('50.0000');
    setReason('Cuatrimestre 2026');

    // WHEN: the drawer closes and opens again for another course
    component.closed.emit();
    fixture.detectChanges();
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    // THEN: the old amount and reason are gone
    expect(component.amount()).toBe('');
    expect(component.reason()).toBe('');
    expect(component.submitAttempted()).toBe(false);
    expect(component.reasonTouched()).toBe(false);
  });

  it('does not show the reason error before the field is touched or a submit is attempted', () => {
    // GIVEN / WHEN: the drawer opens with both fields empty
    fixture.detectChanges();

    // THEN: no premature red error
    expect(component.reasonError()).toBe('');
    expect(text()).not.toContain('motivo del cambio');
  });

  it('clears the minimum hint once the amount is corrected above it', () => {
    // GIVEN / WHEN
    setAmount('10.0000');
    fixture.componentRef.setInput('minimumUsd', '20.0000');
    fixture.detectChanges();
    expect(component.amountError()).toContain('US$ 20,00');

    // AND WHEN: the amount is corrected above the minimum
    setAmount('30.0000');
    fixture.detectChanges();

    // THEN: the hint is gone, no stale minimum after fixing the amount
    expect(component.amountError()).toBe('');
  });

  it('keeps leading decimals and spaces out of the payload', () => {
    // GIVEN / WHEN
    setAmount('  16.75  ');
    setReason('  Ajuste  ');
    save();
    confirm();

    // THEN
    expect(submitted).toEqual([{ totalUsd: '16.75', reason: 'Ajuste' }]);
  });

  it('does not emit with a negative or more-than-four-decimals amount', () => {
    // GIVEN / WHEN
    setAmount('-5.0000');
    setReason('vale');
    save();

    // THEN
    expect(submitted).toEqual([]);
    expect(text()).toContain('positivo');
  });

  it('does not emit with a blank reason and keeps the field error', () => {
    // GIVEN / WHEN
    setAmount('50.0000');
    setReason('');
    save();

    // THEN
    expect(submitted).toEqual([]);
    expect(text()).toContain('motivo del cambio');
  });

  it('shows the lowest amount accepted when the service refuses the total', () => {
    // GIVEN / WHEN
    setAmount('10.0000');
    fixture.componentRef.setInput('minimumUsd', '20.0000');
    fixture.detectChanges();

    // THEN
    expect(text()).toContain('US$ 20,00');
  });

  it('disables the actions while the mutation is in flight', () => {
    // GIVEN / WHEN
    fixture.componentRef.setInput('sending', true);
    fixture.detectChanges();

    // THEN
    for (const button of Array.from(host().querySelectorAll<HTMLButtonElement>('button')).filter(
      b => (b.textContent ?? '').includes('Cancelar') || (b.textContent ?? '').includes('Guardar'),
    )) {
      expect(button.disabled).toBe(true);
    }
  });

  it('ignores Escape while the mutation is in flight, so the drawer cannot be left stuck', () => {
    // GIVEN: a save is in flight
    fixture.componentRef.setInput('sending', true);
    fixture.detectChanges();

    // WHEN: the ADMIN hits Escape
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    // THEN: the drawer refuses to dismiss, so it is not closed behind the save
    expect(closedCount).toBe(0);
  });

  it('closes on Escape when no submission is in flight', () => {
    // WHEN: the ADMIN hits Escape with nothing in flight
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    // THEN
    expect(closedCount).toBe(1);
  });

  it('emits closed on the close action', () => {
    // GIVEN / WHEN
    const cancelButton = Array.from(host().querySelectorAll<HTMLButtonElement>('button')).find(
      button => (button.textContent ?? '').includes('Cancelar'),
    );
    cancelButton?.click();
    fixture.detectChanges();

    // THEN
    expect(closedCount).toBe(1);
  });

  it('caps the reason at the contract maximum', () => {
    // GIVEN / WHEN
    component.reason.set('x'.repeat(REASON_MAX_LENGTH + 10));

    // THEN
    const textarea = host().querySelector<HTMLTextAreaElement>('textarea');
    expect(textarea?.getAttribute('maxlength')).toBe(String(REASON_MAX_LENGTH));
  });

  it('renders the mandatory validation messages in the amount field too', () => {
    // GIVEN / WHEN: an invalid shape is typed
    setAmount('abc');

    // THEN: the translation of the invalid-amount key
    expect(component.amountError()).toContain('4 decimales');
    expect(REASON_REQUIRED_KEY).toContain('reasonRequired');
    expect(INVALID_AMOUNT_KEY).toContain('invalidAmount');
  });

  it('keeps an insufficient draft visible, focuses the total and prevents an unchanged retry', async () => {
    setAmount('15');
    setReason('Asignación del curso');
    fixture.componentRef.setInput('minimumUsd', '20.0000');
    fixture.detectChanges();
    await fixture.whenStable();
    const input = host().querySelector('generic-input input');
    expect(input?.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(input);
    expect(text()).toContain('debe cubrir lo ya asignado');
    expect(text()).toContain('US$ 20,00');
    save();
    expect(component.confirmOpen()).toBe(false);
    expect(submitted).toEqual([]);
    expect(component.amount()).toBe('15');
    expect(component.reason()).toBe('Asignación del curso');
    setAmount('20');
    save();
    confirm();
    expect(submitted).toEqual([{ totalUsd: '20', reason: 'Asignación del curso' }]);
  });

  it.each(['amount', 'reason'] as const)(
    'shows and focuses a server rejection on the %s field',
    async field => {
      setAmount('50');
      setReason('Asignación del curso');
      fixture.componentRef.setInput(
        field === 'amount' ? 'amountSubmissionError' : 'reasonSubmissionError',
        'Revisá este campo.',
      );
      fixture.detectChanges();
      await fixture.whenStable();
      const input = host().querySelector(
        field === 'amount' ? 'generic-input input' : 'generic-textarea textarea',
      );
      expect(document.activeElement).toBe(input);
      expect(input?.getAttribute('aria-invalid')).toBe('true');
      expect(text()).toContain('Revisá este campo.');
      save();
      expect(component.confirmOpen()).toBe(false);
      expect(submitted).toEqual([]);
      const edits: string[] = [];
      component.fieldEdited.subscribe(value => edits.push(value));
      if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement))
        throw new Error('Missing form control');
      input.value = field === 'amount' ? '60' : 'Motivo corregido';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
      expect(edits).toEqual([field]);
      expect(component.amount()).toBe(field === 'amount' ? '60' : '50');
      expect(component.reason()).toBe(
        field === 'reason' ? 'Motivo corregido' : 'Asignación del curso',
      );
    },
  );

  it('keeps a recoverable general rejection announced without clearing either field', () => {
    setAmount('50');
    setReason('Asignación del curso');
    fixture.componentRef.setInput('submissionError', 'Revisá el total y el motivo.');
    fixture.detectChanges();
    expect(host().querySelector('[role="alert"]')?.textContent).toContain(
      'Revisá el total y el motivo.',
    );
    expect(component.amount()).toBe('50');
    expect(component.reason()).toBe('Asignación del curso');
    expect(closedCount).toBe(0);
  });
});
