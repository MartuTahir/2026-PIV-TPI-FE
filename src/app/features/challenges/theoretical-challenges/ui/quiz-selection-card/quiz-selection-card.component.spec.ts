import { ComponentFixture, TestBed } from '@angular/core/testing';
import { expect, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { TheoryItemSummary } from '../../data-access/theory-bank.models';
import { MECHANIC_HINTS, MECHANIC_LABELS } from '../arcade-walkway/mechanic-labels';

import { QuizSelectionCardComponent } from './quiz-selection-card.component';
import { QuizSelection } from './quiz-selection-card.models';

describe('QuizSelectionCardComponent', () => {
  let fixture: ComponentFixture<QuizSelectionCardComponent>;
  let selection: QuizSelection;

  beforeEach(async () => {
    const item: TheoryItemSummary = {
      itemId: 1,
      itemVersionId: 10,
      versionNumber: 1,
      statement: 'Pregunta de prueba',
      type: 'TRUE_FALSE',
      authorId: 'teacher-1',
      totalVersions: 1,
      usedInContents: 0,
      createdAt: '2026-10-01T10:00:00',
    };
    selection = {
      kind: 'bank',
      key: 'bank-10',
      item,
      pointsInput: '100',
    };
    await TestBed.configureTestingModule({
      imports: [QuizSelectionCardComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(QuizSelectionCardComponent);
    fixture.componentRef.setInput('selection', selection);
    fixture.componentRef.setInput('index', 0);
    fixture.componentRef.setInput('statement', 'Pregunta de prueba');
    fixture.componentRef.setInput('typeText', 'Verdadero o falso');
    fixture.componentRef.setInput('complete', true);
    fixture.componentRef.setInput('expanded', false);
    fixture.componentRef.setInput('mechanicLabels', MECHANIC_LABELS);
    fixture.componentRef.setInput('mechanicHints', MECHANIC_HINTS);
    fixture.componentRef.setInput('gradeScale', 100);
    fixture.detectChanges();
  });

  it('renders the selected question and emits the typed edit and remove actions', () => {
    const component = fixture.componentInstance;
    const edit = vi.fn();
    const remove = vi.fn();
    component.toggleEditor.subscribe(edit);
    component.remove.subscribe(remove);

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h3')?.textContent?.trim()).toBe('Pregunta de prueba');
    expect(element.querySelector('.question-number')?.textContent?.trim()).toBe('1');

    Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
      .find(button => button.textContent?.includes('Editar'))
      ?.click();
    Array.from(element.querySelectorAll<HTMLButtonElement>('button'))
      .find(button => button.textContent?.includes('Quitar'))
      ?.click();

    expect(edit).toHaveBeenCalledWith('bank-10');
    expect(remove).toHaveBeenCalledWith('bank-10');
  });
});
