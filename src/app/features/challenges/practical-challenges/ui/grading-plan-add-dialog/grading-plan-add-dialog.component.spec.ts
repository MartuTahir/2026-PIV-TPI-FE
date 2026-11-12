import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { GradingPlanAddDialogComponent, NewAiCriterion } from './grading-plan-add-dialog.component';

describe('GradingPlanAddDialogComponent', () => {
  let fixture: ComponentFixture<GradingPlanAddDialogComponent>;
  let dialog: GradingPlanAddDialogComponent;

  const label = (): string => dialog.aiLabel();
  const description = (): string => dialog.aiDescription();
  const write = (value: { label: string; description: string }): void => {
    dialog.aiLabel.set(value.label);
    dialog.aiDescription.set(value.description);
  };
  const setOpen = (open: boolean): void => {
    fixture.componentRef.setInput('open', open);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(GradingPlanAddDialogComponent);
    dialog = fixture.componentInstance;
    fixture.componentRef.setInput('dimensions', []);
    fixture.componentRef.setInput('mode', 'ai');
    setOpen(true);
  });

  it('keeps the AI criterion being written when the drawer closes without adding it', () => {
    write({ label: 'Nombres claros', description: 'Las variables dicen qué guardan.' });

    setOpen(false);
    setOpen(true);

    expect(label()).toBe('Nombres claros');
    expect(description()).toBe('Las variables dicen qué guardan.');
  });

  it('starts over once the AI criterion is added', () => {
    const added: NewAiCriterion[] = [];
    dialog.addAi.subscribe(criterion => added.push(criterion));
    write({ label: ' Nombres claros ', description: 'Las variables dicen qué guardan.' });

    dialog.submitAi();

    expect(added).toEqual([
      { label: 'Nombres claros', description: 'Las variables dicen qué guardan.' },
    ]);
    expect(label()).toBe('');
    expect(description()).toBe('');
  });

  it('fills the form with an idea the teacher can adapt', () => {
    dialog.useIdea('explains');

    expect(label()).toBe('Explica su solución');
    expect(description()).toContain('README');
  });

  it('lists the dimensions with the ones already in the plan marked and not offered', () => {
    fixture.componentRef.setInput('mode', 'system');
    fixture.componentRef.setInput('dimensions', [
      { value: 'CORRECTNESS', blocked: 'added' },
      { value: 'STYLE', blocked: null },
    ]);
    fixture.detectChanges();
    const drawer = document.body;

    expect(drawer.textContent).toContain('Ya está en el plan');
    expect(drawer.textContent).toContain('Sobre el resultado');
  });
});
