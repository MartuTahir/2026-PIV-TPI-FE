import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import en from '../../../../../../assets/i18n/en.json';
import { I18nPort } from '../../../../../core/i18n';
import { FakeI18nPort, provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { GenericButton, GenericInput, GenericTextarea } from '@2026-p4-fe/ui';

import {
  DEFAULT_GENERATION_FORM,
  EMPTY_TYPE_PERCENT,
  GenerationFormValue,
} from '../../data-access/question-generator.rules';
import { CountFieldComponent } from '../count-field/count-field.component';
import { GeneratorSectionComponent } from '../generator-section/generator-section.component';
import { QuestionTypeCountsComponent } from '../question-type-counts/question-type-counts.component';
import { GenerationRequestFormComponent } from './generation-request-form.component';

describe('GenerationRequestFormComponent (HU85, HU120)', () => {
  let fixture: ComponentFixture<GenerationRequestFormComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [GenerationRequestFormComponent],
    });
    fixture = TestBed.createComponent(GenerationRequestFormComponent);
    fixture.componentRef.setInput('value', DEFAULT_GENERATION_FORM);
    fixture.componentRef.setInput('material', [
      { id: 'doc-1', name: 'Apuntes.pdf', pageCount: 12 },
      { id: 'doc-2', name: 'Guia.pdf', pageCount: 1 },
    ]);
    fixture.detectChanges();
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => host().textContent ?? '';
  const value = (): GenerationFormValue => fixture.componentInstance.value();
  const sections = (): GeneratorSectionComponent[] =>
    fixture.debugElement
      .queryAll(By.directive(GeneratorSectionComponent))
      .map(element => element.componentInstance as GeneratorSectionComponent);
  const section = (title: string): GeneratorSectionComponent =>
    sections().find(candidate => candidate.title() === title)!;
  const countField = (label: string): CountFieldComponent =>
    fixture.debugElement
      .queryAll(By.directive(CountFieldComponent))
      .map(element => element.componentInstance as CountFieldComponent)
      .find(field => field.label() === label)!;
  const typeCounts = (): QuestionTypeCountsComponent =>
    fixture.debugElement.query(By.directive(QuestionTypeCountsComponent))
      .componentInstance as QuestionTypeCountsComponent;
  const click = (label: string, scope: Element = host()): void => {
    const button = [...scope.querySelectorAll('button')].find(
      candidate => candidate.textContent?.trim() === label,
    );
    button!.click();
    fixture.detectChanges();
  };

  it('shows three numbered sections, all open, with a badge each', () => {
    expect(sections().map(card => [card.number(), card.title(), card.badge()])).toEqual([
      [1, 'Material', '0 documentos'],
      [2, 'Cantidad, tipo y dificultad', '10 preguntas'],
      [3, 'Tema e indicaciones', 'Opcional'],
    ]);
    expect(host().querySelector('generic-disclosure')).toBeNull();
    expect(host().querySelector('[data-group="documents"]')).not.toBeNull();
  });

  it('keeps the difficulties in the section of the quantity, under their total', () => {
    const quantity = fixture.debugElement
      .queryAll(By.directive(GeneratorSectionComponent))
      .find(card => (card.componentInstance as GeneratorSectionComponent).number() === 2)!
      .nativeElement as HTMLElement;

    expect(quantity.querySelector('[data-group="difficulty"] legend')?.textContent).toContain(
      'Total por dificultad',
    );
    expect(quantity.querySelector('[data-group="questions"]')).not.toBeNull();
  });

  it('keeps the topic and the instructions as two fields of one section', () => {
    const topic = host().querySelector('[data-group="optional"]')!;

    expect(topic.querySelector('generic-input')).not.toBeNull();
    expect(topic.querySelector('generic-textarea')).not.toBeNull();
  });

  it('HU92 - draws a segment of the bar for each level, as long as its questions', () => {
    fixture.componentRef.setInput('value', {
      ...DEFAULT_GENERATION_FORM,
      difficultyCount: { easy: 4, medium: 3, hard: 2 },
    });
    fixture.detectChanges();

    const grow = [...host().querySelectorAll<HTMLElement>('.stack .segment')].map(
      segment => segment.style.flexGrow,
    );
    expect(grow).toEqual(['4', '3', '2', '1']);
  });

  it('HU92 - the button says how many questions it asks for', () => {
    expect(text()).toContain('Generar 10 preguntas');

    typeCounts().counts.set(EMPTY_TYPE_PERCENT);
    fixture.detectChanges();

    expect(text()).toContain('Generar preguntas');
  });

  it('sends with one full-width button', () => {
    const submit = fixture.debugElement
      .queryAll(By.directive(GenericButton))
      .map(element => element.componentInstance as GenericButton)
      .find(button => button.type() === 'submit')!;

    expect(submit.block()).toBe(true);
  });

  it('says how many documents are chosen in the badge of the material', () => {
    fixture.componentRef.setInput('value', {
      ...DEFAULT_GENERATION_FORM,
      documents: [{ documentId: 'doc-2', pageFrom: null, pageTo: null }],
    });
    fixture.detectChanges();

    expect(section('Material').badge()).toBe('1 documento');
    expect(section('Material').tone()).toBe('success');
  });

  it('shows the error of the material in its section', () => {
    fixture.componentRef.setInput('errors', { documents: 'Elegí al menos un documento.' });
    fixture.detectChanges();

    expect(text()).toContain('Elegí al menos un documento.');
  });

  it('the total is the sum of the questions by type', () => {
    const quantity = 'Cantidad, tipo y dificultad';
    expect(section(quantity).badge()).toBe('10 preguntas');

    typeCounts().counts.set({ ...DEFAULT_GENERATION_FORM.typeCount, cloze: 2 });
    fixture.detectChanges();

    expect(value().typeCount.cloze).toBe(2);
    expect(section(quantity).badge()).toBe('12 preguntas');
  });

  it('says one question in singular', () => {
    typeCounts().counts.set({ ...EMPTY_TYPE_PERCENT, multipleChoice: 1 });
    fixture.detectChanges();

    expect(section('Cantidad, tipo y dificultad').badge()).toBe('1 pregunta');
    expect(text()).toContain('Generar 1 pregunta');
    expect(text()).toContain('de 1 pregunta.');
    expect(text()).not.toContain('1 preguntas');
  });

  it('a new total spreads among the difficulties with their proportions', () => {
    typeCounts().counts.set({ ...EMPTY_TYPE_PERCENT, multipleChoice: 20 });
    fixture.detectChanges();

    expect(value().difficultyCount).toEqual({ easy: 6, medium: 10, hard: 4 });

    // Down and back up again: the proportions are the professor's, not the last rounding.
    typeCounts().counts.set({ ...EMPTY_TYPE_PERCENT, multipleChoice: 1 });
    fixture.detectChanges();
    typeCounts().counts.set({ ...EMPTY_TYPE_PERCENT, multipleChoice: 10 });
    fixture.detectChanges();

    expect(value().difficultyCount).toEqual({ easy: 3, medium: 5, hard: 2 });
  });

  it('edits a difficulty, and the meter says how many are spread', () => {
    countField('Fácil').valueChange.emit(1);
    fixture.detectChanges();

    expect(value().difficultyCount).toEqual({ easy: 1, medium: 5, hard: 2 });
    expect(text()).toContain('Repartiste 8 de 10 preguntas.');
  });

  it('no difficulty can take more than the questions left to spread', () => {
    countField('Fácil').valueChange.emit(1);
    fixture.detectChanges();

    expect(countField('Fácil').max()).toBe(3);
    expect(countField('Difícil').max()).toBe(4);
  });

  it('splits the difficulty in equal parts', () => {
    click('Repartir en partes iguales', host().querySelector('.actions-row')!);

    expect(value().difficultyCount).toEqual({ easy: 4, medium: 3, hard: 3 });
  });

  it('describes the group of the questions with its hint and total, and its error', () => {
    const fieldset = (): Element => host().querySelector('fieldset[aria-describedby~="type-sum"]')!;

    expect(fieldset().getAttribute('aria-describedby')).toBe('type-hint type-sum');

    fixture.componentRef.setInput('errors', { totalQuestions: 'Pedí entre 1 y 30 preguntas.' });
    fixture.detectChanges();

    expect(fieldset().getAttribute('aria-describedby')).toBe('type-hint type-sum type-error');
    expect(text()).toContain('Pedí entre 1 y 30 preguntas.');
  });

  it('shows the loaded value of "Ajustar el pedido"', () => {
    fixture.componentRef.setInput('value', {
      ...DEFAULT_GENERATION_FORM,
      focusTopic: 'normalización',
      instructions: 'Preguntas cortas, sin código.',
    });
    fixture.detectChanges();

    const focus = fixture.debugElement
      .queryAll(By.directive(GenericInput))
      .map(element => element.componentInstance as GenericInput)
      .find(input => input.label() === 'Tema de foco')!;
    const textarea = fixture.debugElement.query(By.directive(GenericTextarea))
      .componentInstance as GenericTextarea;

    expect(focus.value()).toBe('normalización');
    expect(textarea.value()).toBe('Preguntas cortas, sin código.');
  });

  it('says the hand-made field errors in one polite region, not one alert per field', () => {
    fixture.componentRef.setInput('errors', {
      documents: 'Elegí al menos un documento.',
      difficultyCount: 'Repartí las 10 preguntas.',
    });
    fixture.detectChanges();

    expect(host().querySelector('[role="alert"]')).toBeNull();
    const summary = host().querySelector('p.visually-hidden[role="status"]');
    expect(summary?.textContent).toContain('Elegí al menos un documento.');
    expect(summary?.textContent).toContain('Repartí las 10 preguntas.');
  });
});

/** Flattens a nested dictionary into dot-separated keys, as the fake port expects it. */
const flatten = (node: unknown, prefix = ''): Record<string, string> =>
  typeof node !== 'object' || node === null
    ? { [prefix]: String(node) }
    : Object.entries(node).reduce<Record<string, string>>(
        (flat, [key, value]) => ({ ...flat, ...flatten(value, prefix ? `${prefix}.${key}` : key) }),
        {},
      );

describe('GenerationRequestFormComponent in English (HU92)', () => {
  it('shows the hint of the instructions in English when English is active', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: I18nPort, useValue: new FakeI18nPort(flatten(en)) }],
      imports: [GenerationRequestFormComponent],
    });
    const fixture = TestBed.createComponent(GenerationRequestFormComponent);
    fixture.componentRef.setInput('value', DEFAULT_GENERATION_FORM);
    fixture.componentRef.setInput('material', []);
    fixture.detectChanges();

    const textarea = fixture.debugElement.query(By.directive(GenericTextarea))
      .componentInstance as GenericTextarea;

    expect(textarea.hint()).toBe('Optional. These do not change the number, types or difficulty.');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Opcional.');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('#type-hint')?.textContent?.trim(),
    ).toBe(
      'You can ask for up to 30 questions per request. Calculated and drag-and-drop types are created by hand in the bank.',
    );
  });
});
