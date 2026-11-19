import { ComponentFixture, TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { GradeChange } from '../../data-access/code-review.models';
import { GradeCorrectionModalComponent } from './grade-correction-modal.component';

const render = (
  patch: Record<string, unknown> = {},
): { fixture: ComponentFixture<GradeCorrectionModalComponent>; saved: GradeChange[] } => {
  TestBed.configureTestingModule({
    imports: [GradeCorrectionModalComponent],
    providers: [provideSystemSettingsTesting(), provideSpanishI18n()],
  });
  const fixture = TestBed.createComponent(GradeCorrectionModalComponent);
  const inputs: Record<string, unknown> = { open: true, aiGrade: 70, ...patch };
  for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
  const saved: GradeChange[] = [];
  fixture.componentInstance.save.subscribe(change => saved.push(change));
  fixture.detectChanges();
  return { fixture, saved };
};

const bodyText = (): string => document.body.textContent?.replace(/\s+/g, ' ') ?? '';

const saveButton = (): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find(
    element => element.textContent?.trim() === 'Guardar nota',
  );

describe('GradeCorrectionModalComponent', () => {
  it('shows the grade of the automatic correction and says the student does not see the reason', () => {
    render();

    expect(bodyText()).toContain('Corregir la nota');
    expect(bodyText()).toContain('La corrección automática le puso 70.');
    expect(bodyText()).toContain('Nota de la IA');
    expect(bodyText()).toContain('Nota nueva');
    expect(bodyText()).toContain('el alumno no lo ve');
    expect(bodyText()).toContain('Solo cambia la nota final');
  });

  it('moves the focus to the new grade when it opens', () => {
    render();

    const input = document.querySelector('input');
    expect(input).not.toBeNull();
    expect(document.activeElement).toBe(input);
  });

  it('demands a valid grade and a reason before it saves', () => {
    const { fixture, saved } = render();
    const component = fixture.componentInstance;

    expect(saveButton()?.disabled).toBe(true);
    component.quality.set('80');
    fixture.detectChanges();
    expect(saveButton()?.disabled).toBe(true);
    component.reason.set('   ');
    fixture.detectChanges();
    expect(saveButton()?.disabled).toBe(true);
    component.quality.set('101');
    component.reason.set('Faltaba un caso de prueba');
    fixture.detectChanges();
    expect(saveButton()?.disabled).toBe(true);
    expect(component.qualityError()).toContain('0 a 100');

    component.quality.set('80,5');
    fixture.detectChanges();
    expect(saveButton()?.disabled).toBe(false);
    saveButton()?.click();
    expect(saved).toEqual([{ quality: 80.5, reason: 'Faltaba un caso de prueba' }]);
  });

  it('asks a destructive confirmation before it saves a failing grade', () => {
    const { fixture, saved } = render({ passingThreshold: 60 });
    const component = fixture.componentInstance;
    component.quality.set('40');
    component.reason.set('No cumple lo pedido');

    component.confirmSave();
    expect(component.confirming()).toBe('belowThreshold');
    expect(saved).toHaveLength(0);

    component.onConfirmCancelled();
    expect(saved).toHaveLength(0);

    component.confirmSave();
    component.onConfirmed();
    expect(saved).toEqual([{ quality: 40, reason: 'No cumple lo pedido' }]);
  });

  it('does not ask for the confirmation when the grade passes', () => {
    const { fixture, saved } = render({ passingThreshold: 60 });
    const component = fixture.componentInstance;
    component.quality.set('60');
    component.reason.set('Alcanza');

    component.confirmSave();

    expect(component.confirming()).toBeNull();
    expect(saved).toHaveLength(1);
  });

  it('offers the waiver of the minimums only when the attempt failed one, and confirms it', () => {
    const met = render({ requiredMinimumsMet: true });
    expect(met.fixture.componentInstance.minimumsFailed()).toBe(false);
    TestBed.resetTestingModule();

    const { fixture, saved } = render({ requiredMinimumsMet: false, passingThreshold: 60 });
    const component = fixture.componentInstance;
    expect(bodyText()).toContain('Aprobar aunque no cumpla los mínimos obligatorios');
    component.quality.set('75');
    component.reason.set('Aprobado por excepción');
    component.waived.set(true);

    component.confirmSave();
    expect(component.confirming()).toBe('waiver');
    expect(saved).toHaveLength(0);

    component.onConfirmed();
    expect(saved).toEqual([
      { quality: 75, reason: 'Aprobado por excepción', minimumsWaived: true },
    ]);
  });

  it('shows the failure inside the dialog and blocks it while the request is in flight', () => {
    const { fixture } = render({
      errorKey: 'practicalReview.code.review.errors.adjust.validation',
    });
    expect(bodyText()).toContain('Revisá la nota y el motivo');

    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();
    const cancelled: void[] = [];
    fixture.componentInstance.cancelled.subscribe(() => cancelled.push());
    fixture.componentInstance.close();
    expect(cancelled).toHaveLength(0);
  });

  it('starts clean on every open', () => {
    const { fixture } = render();
    const component = fixture.componentInstance;
    component.quality.set('55');
    component.reason.set('Algo');

    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    expect(component.quality()).toBe('');
    expect(component.reason()).toBe('');
  });
});
