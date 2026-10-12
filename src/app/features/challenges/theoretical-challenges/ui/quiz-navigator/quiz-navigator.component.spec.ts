import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { QuizNavigatorComponent } from './quiz-navigator.component';
import { QuizNavigatorItem } from './quiz-navigator.models';

describe('QuizNavigatorComponent', () => {
  let fixture: ComponentFixture<QuizNavigatorComponent>;
  let host: HTMLElement;
  let emittedIndex: number | null;

  const sampleItems: QuizNavigatorItem[] = [
    {
      index: 0,
      key: 'draft-1',
      statement: '¿Qué es polimorfismo?',
      type: 'MULTIPLE_CHOICE',
      typeLabel: 'Opción múltiple',
      kind: 'draft',
      isComplete: true,
      points: '10',
      hasPointsError: false,
    },
    {
      index: 1,
      key: 'draft-2',
      statement: '',
      type: 'TRUE_FALSE',
      typeLabel: 'Verdadero / Falso',
      kind: 'draft',
      isComplete: false,
      points: '',
      hasPointsError: false,
    },
    {
      index: 2,
      key: 'bank-100',
      statement: 'Calcular complejidad O(n)',
      type: 'NUMERIC',
      typeLabel: 'Numérica',
      kind: 'bank',
      isComplete: true,
      points: '15',
      hasPointsError: false,
    },
  ];

  beforeEach(() => {
    emittedIndex = null;
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(QuizNavigatorComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.selectQuestion.subscribe(idx => {
      emittedIndex = idx;
    });
  });

  it('renders an empty message when no items are present', () => {
    fixture.componentRef.setInput('items', []);
    fixture.detectChanges();

    expect(host.querySelector('.navigator-empty')).not.toBeNull();
    expect(host.querySelector('.navigator-nav')).toBeNull();
  });

  it('renders the question items with their number, statement, type, and points', () => {
    fixture.componentRef.setInput('items', sampleItems);
    fixture.detectChanges();

    const buttons = host.querySelectorAll<HTMLButtonElement>('.nav-button');
    expect(buttons.length).toBe(3);

    expect(buttons[0].textContent).toContain('1');
    expect(buttons[0].textContent).toContain('¿Qué es polimorfismo?');
    expect(buttons[0].textContent).toContain('10 pts');

    // Untitled draft falls back to default label
    expect(buttons[1].textContent).toContain('2');
    expect(buttons[1].textContent).toContain('Nueva pregunta sin enunciado');
  });

  it('computes and displays complete and incomplete counts', () => {
    fixture.componentRef.setInput('items', sampleItems);
    fixture.detectChanges();

    expect(fixture.componentInstance.completeCount()).toBe(2);
    expect(fixture.componentInstance.incompleteCount()).toBe(1);

    const summary = host.querySelector('.status-summary');
    expect(summary?.textContent).toContain('1');
    expect(summary?.textContent).toContain('2');
  });

  it('filters only incomplete items when the pending filter chip is clicked', () => {
    fixture.componentRef.setInput('items', sampleItems);
    fixture.detectChanges();

    const chip = host.querySelector<HTMLButtonElement>('.filter-chip');
    expect(chip).not.toBeNull();
    chip?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.filterIncompleteOnly()).toBe(true);
    const visibleButtons = host.querySelectorAll<HTMLButtonElement>('.nav-button');
    expect(visibleButtons.length).toBe(1);
    expect(visibleButtons[0].textContent).toContain('2');

    // Clicking again restores all items
    chip?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.filterIncompleteOnly()).toBe(false);
    expect(host.querySelectorAll<HTMLButtonElement>('.nav-button').length).toBe(3);
  });

  it('emits selectQuestion when an item button is clicked', () => {
    fixture.componentRef.setInput('items', sampleItems);
    fixture.detectChanges();

    const buttons = host.querySelectorAll<HTMLButtonElement>('.nav-button');
    buttons[2].click();

    expect(emittedIndex).toBe(2);
  });

  it('applies active styles when activeIndex matches item index', () => {
    fixture.componentRef.setInput('items', sampleItems);
    fixture.componentRef.setInput('activeIndex', 1);
    fixture.detectChanges();

    const buttons = host.querySelectorAll<HTMLButtonElement>('.nav-button');
    expect(buttons[1].classList.contains('is-active')).toBe(true);
    expect(buttons[0].classList.contains('is-active')).toBe(false);
  });
});
