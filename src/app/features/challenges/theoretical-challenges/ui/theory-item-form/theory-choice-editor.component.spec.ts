import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { TheoryChoiceEditorComponent } from './theory-choice-editor.component';

describe('TheoryChoiceEditorComponent', () => {
  let fixture: ComponentFixture<TheoryChoiceEditorComponent>;
  let component: TheoryChoiceEditorComponent;

  const setInputs = (values: Record<string, unknown>): void => {
    for (const [name, value] of Object.entries(values)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(TheoryChoiceEditorComponent);
    component = fixture.componentInstance;
    setInputs({
      options: ['Java', 'Python', 'TypeScript'],
      mode: 'SINGLE',
      kind: 'SINGLE',
      modeOptions: [
        { value: 'SINGLE', label: 'One answer' },
        { value: 'MULTIPLE', label: 'Several answers' },
        { value: 'WEIGHTED', label: 'Weights' },
      ],
      modeHelp: 'Choose the scoring rule',
      partial: false,
      penaltyLabel: 'Apply a penalty',
      penaltyHelp: 'Subtracts what the question is worth',
      penalty: false,
      usesWeights: false,
      multipleAnswers: false,
      positiveWeightsSum: 100,
      negativeWeightsSum: 0,
      invalidWeightRange: false,
      weightsValid: true,
      weights: [100, 0, 0],
      correctIndexes: [0],
      correctIndex: 0,
      errors: {},
    });
  });

  it.each(['SINGLE', 'MULTIPLE', 'WEIGHTED'])(
    'emits the supported scoring kind %s from the select',
    kind => {
      const changed = vi.fn();
      component.kindChanged.subscribe(changed);
      fixture.debugElement.query(By.css('generic-select')).triggerEventHandler('valueChange', kind);
      expect(changed).toHaveBeenCalledExactlyOnceWith(kind);
      expect(component.kind()).toBe('SINGLE');
    },
  );

  it.each(['', 'ALL_OR_NOTHING', 'unexpected'])('ignores an unsupported scoring kind %s', kind => {
    const changed = vi.fn();
    component.kindChanged.subscribe(changed);
    fixture.debugElement.query(By.css('generic-select')).triggerEventHandler('valueChange', kind);
    expect(changed).not.toHaveBeenCalled();
  });

  it('marks only the selected single-choice option as correct', () => {
    setInputs({ correctIndex: 2 });
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      '.option-row',
    );
    expect([...rows].map(row => row.classList.contains('is-correct'))).toEqual([
      false,
      false,
      true,
    ]);
    expect(component.isCorrect(0)).toBe(false);
    expect(component.isCorrect(2)).toBe(true);
  });

  it('marks each correct option in the multiple-answer mode', () => {
    setInputs({
      mode: 'ALL_OR_NOTHING',
      kind: 'MULTIPLE',
      multipleAnswers: true,
      correctIndexes: [0, 2],
    });
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      '.option-row',
    );
    expect([...rows].map(row => row.classList.contains('is-correct'))).toEqual([true, false, true]);
    expect((fixture.nativeElement as HTMLElement).querySelector('.partial-toggle')).not.toBeNull();
  });

  it('distinguishes correct weighted options from penalties and zero weights', () => {
    setInputs({ mode: 'WEIGHTED', kind: 'WEIGHTED', usesWeights: true, weights: [100, -25, 0] });
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      '.option-row',
    );
    expect(rows[0].classList.contains('is-correct')).toBe(true);
    expect(rows[1].classList.contains('is-penalty')).toBe(true);
    expect(component.isCorrect(1)).toBe(false);
    expect(component.isCorrect(2)).toBe(false);
    expect(component.isCorrect(9)).toBe(false);
    expect(component.weight(9)).toBe('0');
  });

  it('emits the clicked option index without changing the input-owned selection', () => {
    const changed = vi.fn();
    component.correctToggled.subscribe(changed);
    fixture.debugElement.queryAll(By.css('.correct-selector-btn'))[1].triggerEventHandler('click');
    expect(changed).toHaveBeenCalledExactlyOnceWith(1);
    expect(component.correctIndex()).toBe(0);
  });

  it('forwards an edited option with its row index', () => {
    const changed = vi.fn();
    component.optionChanged.subscribe(changed);
    fixture.debugElement
      .queryAll(By.css('.option-input-wrapper generic-input'))[2]
      .triggerEventHandler('valueChange', 'Kotlin');
    expect(changed).toHaveBeenCalledExactlyOnceWith({ index: 2, value: 'Kotlin' });
    expect(component.options()).toEqual(['Java', 'Python', 'TypeScript']);
  });

  it('converts a typed weight into a numeric output for the parent', () => {
    setInputs({ mode: 'WEIGHTED', kind: 'WEIGHTED', usesWeights: true });
    const changed = vi.fn();
    component.weightChanged.subscribe(changed);
    fixture.debugElement
      .queryAll(By.css('.weight-input-wrapper generic-input'))[1]
      .triggerEventHandler('valueChange', '-12.5');
    expect(changed).toHaveBeenCalledExactlyOnceWith({ index: 1, value: -12.5 });
    expect(component.weights()).toEqual([100, 0, 0]);
  });

  it('renders and forwards weight lock changes for correct answers', () => {
    setInputs({
      mode: 'WEIGHTED',
      kind: 'WEIGHTED',
      usesWeights: true,
      weights: [60, 40, 0],
      weightLocks: [0],
    });
    const changed = vi.fn();
    component.weightLockToggled.subscribe(changed);
    const locks = fixture.debugElement.queryAll(By.css('.weight-lock'));
    expect(locks).toHaveLength(2);
    expect(locks[0].attributes['aria-pressed']).toBe('true');
    expect(locks[1].attributes['aria-pressed']).toBe('false');
    locks[1].triggerEventHandler('click');
    expect(changed).toHaveBeenCalledExactlyOnceWith(1);
    expect(component.weightLocks()).toEqual([0]);
  });

  it('forwards splitting weights from the weighted summary', () => {
    setInputs({ mode: 'WEIGHTED', kind: 'WEIGHTED', usesWeights: true });
    const split = vi.fn();
    component.splitWeights.subscribe(split);
    fixture.debugElement
      .query(By.css('.weights-summary generic-button'))
      .triggerEventHandler('click');
    expect(split).toHaveBeenCalledOnce();
  });

  it('forwards partial scoring and penalty choices independently', () => {
    setInputs({ kind: 'MULTIPLE', mode: 'ALL_OR_NOTHING', multipleAnswers: true });
    const partial = vi.fn();
    const penalty = vi.fn();
    component.partialChanged.subscribe(partial);
    component.penaltyChanged.subscribe(penalty);
    const checkboxes = fixture.debugElement.queryAll(By.css('generic-checkbox'));
    checkboxes[0].triggerEventHandler('checkedChange', true);
    checkboxes[1].triggerEventHandler('checkedChange', true);
    expect(partial).toHaveBeenCalledExactlyOnceWith(true);
    expect(penalty).toHaveBeenCalledExactlyOnceWith(true);
    expect(component.partial()).toBe(false);
    expect(component.penalty()).toBe(false);
  });

  it('emits add and remove requests with the requested option index', () => {
    const added = vi.fn();
    const removed = vi.fn();
    component.optionAdded.subscribe(added);
    component.optionRemoved.subscribe(removed);
    fixture.debugElement
      .query(By.css('.section-actions generic-button'))
      .triggerEventHandler('click');
    fixture.debugElement
      .queryAll(By.css('.option-row generic-button'))[1]
      .triggerEventHandler('click');
    expect(added).toHaveBeenCalledOnce();
    expect(removed).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('does not offer removal while the question has only two options', () => {
    setInputs({ options: ['Java', 'Python'] });
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.option-row generic-button'),
    ).toHaveLength(0);
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.correct-selector-btn'),
    ).toHaveLength(2);
  });

  it('shows backend payload and correction errors beside the editor', () => {
    setInputs({
      errors: {
        'payload.options': 'Options must differ',
        'criterion.correct_index': 'Choose an answer',
      },
    });
    const messages = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('.field-error-banner'),
    ] as HTMLElement[];
    expect(messages.map(message => message.textContent?.trim())).toEqual([
      'Options must differ',
      'Choose an answer',
    ]);
    expect(component.error('unknown')).toBe('');
  });
});
