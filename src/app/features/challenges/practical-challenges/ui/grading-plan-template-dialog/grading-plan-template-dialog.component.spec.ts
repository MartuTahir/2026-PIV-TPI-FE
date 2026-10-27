import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { GradingPlanTemplateDialogComponent } from './grading-plan-template-dialog.component';

describe('GradingPlanTemplateDialogComponent', () => {
  let fixture: ComponentFixture<GradingPlanTemplateDialogComponent>;
  let saved: string[];
  let closed: number;
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const button = (label: string): HTMLButtonElement => {
    const found = [...root().querySelectorAll('button')].find(candidate =>
      candidate.textContent?.includes(label),
    );
    if (!found) throw new Error(`no button "${label}"`);
    return found;
  };
  const type = (value: string): void => {
    fixture.componentRef.setInput('name', value);
    fixture.detectChanges();
  };

  beforeEach(() => {
    saved = [];
    closed = 0;
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(GradingPlanTemplateDialogComponent);
    fixture.componentInstance.save.subscribe(name => saved.push(name));
    fixture.componentInstance.closed.subscribe(() => closed++);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('asks for a required name, capped at 100 characters, labelled for everyone', () => {
    const input = root().querySelector<HTMLInputElement>('input');
    expect(input?.getAttribute('maxlength')).toBe('100');
    expect(input?.required).toBe(true);
    expect(root().textContent).toContain('Nombre de la plantilla');
    expect(root().textContent).not.toContain('Ingresá un nombre');
  });

  it('shows the required error inline on the first try and sends nothing', () => {
    type('   ');
    button('Guardar plantilla').click();
    fixture.detectChanges();

    expect(saved).toEqual([]);
    expect(root().textContent).toContain('Ingresá un nombre para la plantilla.');
    expect(root().querySelector('input')?.getAttribute('aria-invalid')).toBe('true');
  });

  it('rejects a name over 100 characters', () => {
    type('x'.repeat(101));
    button('Guardar plantilla').click();
    fixture.detectChanges();

    expect(saved).toEqual([]);
    expect(root().textContent).toContain('hasta 100 caracteres');
  });

  it('sends the trimmed name', () => {
    type('  Mi plantilla  ');
    button('Guardar plantilla').click();
    expect(saved).toEqual(['Mi plantilla']);
  });

  it('warns before replacing and names the action', () => {
    fixture.componentRef.setInput('overwriting', true);
    fixture.detectChanges();

    expect(root().textContent).toContain('Ya tenés una plantilla con ese nombre');
    expect(button('Reemplazar plantilla')).toBeTruthy();
  });

  it('blocks a second click and cannot be dismissed while saving', () => {
    type('Mine');
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();

    expect(button('Guardando').disabled).toBe(true);
    expect(button('Cancelar').disabled).toBe(true);
    button('Guardando').click();
    expect(saved).toEqual([]);
  });

  it('shows the failure text it is given and keeps what was typed', () => {
    type('Mine');
    fixture.componentRef.setInput(
      'failure',
      'rubricAuthoring.gradingPlan.templates.errors.unexpected',
    );
    fixture.detectChanges();

    expect(root().textContent).toContain('No pudimos guardar la plantilla');
    expect(root().querySelector<HTMLInputElement>('input')?.value).toBe('Mine');
  });

  it('closes from the cancel button', () => {
    button('Cancelar').click();
    expect(closed).toBe(1);
  });
});
