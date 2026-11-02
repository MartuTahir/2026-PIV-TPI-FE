import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { TypeDifficultyPlan } from '../../data-access/question-generator.rules';
import { TypeDifficultyCustomComponent } from './type-difficulty-custom.component';

describe('TypeDifficultyCustomComponent', () => {
  let fixture: ComponentFixture<TypeDifficultyCustomComponent>;
  let applied: TypeDifficultyPlan[];

  const create = (type: 'MULTIPLE_CHOICE' | 'TRUE_FALSE', count: number): void => {
    TestBed.configureTestingModule({
      imports: [TypeDifficultyCustomComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(TypeDifficultyCustomComponent);
    fixture.componentRef.setInput('type', type);
    fixture.componentRef.setInput('count', count);
    applied = [];
    fixture.componentInstance.applied.subscribe(plan => applied.push(plan));
    fixture.detectChanges();
  };

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const buttons = (): HTMLButtonElement[] => [...element().querySelectorAll('button')];
  const done = (): HTMLButtonElement => buttons().at(-1)!;
  const increase = (rowSelector: string, index: number): void => {
    const field = element().querySelectorAll(rowSelector)[index];
    field.querySelectorAll('button')[1].click();
    fixture.detectChanges();
  };

  it('asks only for the difficulties of a type that is not a multiple choice', () => {
    create('TRUE_FALSE', 2);
    expect(element().querySelectorAll('.question').length).toBe(0);
    expect(element().querySelectorAll('.levels app-count-field').length).toBe(3);
  });

  it('starts from what the type asks for and hands the plan over', () => {
    create('TRUE_FALSE', 2);
    done().click();
    expect(applied).toEqual([
      { mode: 'CUSTOM', custom: { easy: 1, medium: 1, hard: 0 }, choices: [] },
    ]);
  });

  it('does not finish while the sum differs from the questions of the type', () => {
    create('TRUE_FALSE', 2);
    increase('.levels app-count-field', 2);
    done().click();
    fixture.detectChanges();
    expect(applied).toEqual([]);
    expect(element().querySelector('.hint.error')).not.toBeNull();
  });

  it('names the columns once, over the steppers of every question', () => {
    create('MULTIPLE_CHOICE', 2);

    const columns = [...element().querySelectorAll('.columns span')].map(c =>
      c.textContent?.trim(),
    );
    expect(columns).toEqual(['Pregunta', 'Dificultad', 'Opciones', 'Respuestas correctas']);
    expect(element().querySelectorAll('.question app-count-field .row.bare').length).toBe(4);
  });

  it('lists one row per question and keeps at least one wrong option', () => {
    create('MULTIPLE_CHOICE', 2);
    expect(element().querySelectorAll('.question').length).toBe(2);

    const correct = (): Element =>
      element().querySelectorAll('.question')[0].querySelectorAll('app-count-field')[1];
    for (let step = 0; step < 5; step++) {
      correct().querySelectorAll('button')[1].click();
      fixture.detectChanges();
    }
    done().click();
    expect(applied[0].choices).toEqual([
      { options: 4, correct: 3 },
      { options: 4, correct: 1 },
    ]);
  });
});
