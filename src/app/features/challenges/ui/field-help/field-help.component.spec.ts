import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { provideFakeAuthoringParameters } from '../../data-access/authoring-parameters.testing';
import { FieldHelpService, HelpField } from '../../data-access/field-help.service';
import { FieldHelpComponent } from './field-help.component';

describe('FieldHelpComponent', () => {
  let fixture: ComponentFixture<FieldHelpComponent>;

  async function render(field: HelpField): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [FieldHelpComponent],
      providers: [provideSpanishI18n(), provideFakeAuthoringParameters()],
    }).compileComponents();
    fixture = TestBed.createComponent(FieldHelpComponent);
    fixture.componentRef.setInput('field', field);
    fixture.detectChanges();
  }

  function button(): HTMLButtonElement {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button')!;
  }

  it('renders one real button that is not a submit, so it never sends a form', async () => {
    await render('coins');

    expect(button().type).toBe('button');
  });

  it('names the button after the field, not just "help"', async () => {
    await render('retries');

    expect(button().getAttribute('aria-label')).toBe('Ayuda sobre: Reintentos permitidos');
  });

  it('uses the shared information icon for every field help button', async () => {
    await render('coins');

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('generic-status-icon[tone="info"]')).not.toBeNull();
    expect(root.querySelector('.question')).toBeNull();
  });

  it('is reachable by keyboard like any button', async () => {
    await render('coins');

    expect(button().tabIndex).toBeGreaterThanOrEqual(0);
    button().focus();
    expect(document.activeElement).toBe(button());
  });

  it('opens a closable pop that shows the help in steps, with the live Backoffice figure', async () => {
    await render('retries');
    button().click();
    fixture.detectChanges();
    await fixture.whenStable();

    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Reintentos permitidos');
    const step = dialog.querySelector('.live .step')?.textContent ?? '';
    expect(step).toContain('Cuántas veces más puede volver a intentarlo');
    expect(step).not.toContain('Con 0');
    expect(dialog.textContent).toContain('Paso 1 de 3');
    expect(dialog.querySelector('button[aria-label="Cerrar la ayuda"]')).not.toBeNull();
  });

  it('cuts the help into one step per idea and keeps the live figure on the last one', () => {
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), provideFakeAuthoringParameters()],
    });
    const steps = TestBed.inject(FieldHelpService).steps('retries');

    expect(steps).toEqual([
      'Cuántas veces más puede volver a intentarlo el alumno si no aprueba en el primer intento.',
      'Con 0, el alumno tiene una sola oportunidad.',
      'Podés permitir hasta 4 reintentos.',
    ]);

    const timeLimitSteps = TestBed.inject(FieldHelpService).steps('timeLimitMinutes');
    expect(timeLimitSteps.length).toBe(2);
    expect(timeLimitSteps[0]).toContain('Establece el tiempo máximo en minutos');
    expect(timeLimitSteps[1]).toContain('Si lo dejás vacío, el intento no tendrá límite de tiempo');
  });
});
