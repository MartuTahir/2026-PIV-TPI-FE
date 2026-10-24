import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import en from '../../../../../../assets/i18n/en.json';
import { I18nPort } from '../../../../../core/i18n';
import { FakeI18nPort, provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { GenericCheckbox, GenericInput, GenericTextarea } from '@2026-p4-fe/ui';

import {
  DEFAULT_GENERATION_FORM,
  EMPTY_TYPE_PERCENT,
  GenerationFormValue,
} from '../../data-access/question-generator.rules';
import {
  GenerationRequestFormComponent,
  parseNumberField,
} from './generation-request-form.component';

describe('parseNumberField', () => {
  it('reads a number and leaves an empty field empty', () => {
    expect(parseNumberField(' 12 ')).toBe(12);
    expect(parseNumberField('')).toBeNull();
    expect(parseNumberField('doce')).toBeNull();
  });
});

describe('GenerationRequestFormComponent (HU85)', () => {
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

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  const inputLabelled = (label: string): GenericInput =>
    fixture.debugElement
      .queryAll(By.directive(GenericInput))
      .map(element => element.componentInstance as GenericInput)
      .find(input => input.label() === label)!;

  it('lists the course material with its page count', () => {
    expect(text()).toContain('Apuntes.pdf');
    expect(text()).toContain('12 páginas');
    expect(text()).toContain('1 página');
  });

  it('picking a document adds it and opens its page range', () => {
    const checkbox = fixture.debugElement.query(By.directive(GenericCheckbox))
      .componentInstance as GenericCheckbox;

    checkbox.checked.set(true);
    fixture.detectChanges();

    expect(fixture.componentInstance.value().documents).toEqual([
      { documentId: 'doc-1', pageFrom: null, pageTo: null },
    ]);
    inputLabelled('Hasta la página (Apuntes.pdf)').value.set('6');
    fixture.detectChanges();
    expect(fixture.componentInstance.value().documents[0]?.pageTo).toBe(6);
  });

  it('shows the running total of the split by type', () => {
    expect(text()).toContain('Suma: 100 %');

    inputLabelled('Respuesta abierta').value.set('');
    fixture.detectChanges();

    expect(text()).toContain('Suma: 80 %');
    expect(Number.isNaN(fixture.componentInstance.value().typePercent.openAnswer)).toBe(true);
  });

  describe('the help of the split by type (HU92, task 10910)', () => {
    const typeGroup = (): HTMLFieldSetElement =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLFieldSetElement>(
        'fieldset[aria-describedby~="type-sum"]',
      )!;

    it('says which types the AI generates and that the rest are made by hand', () => {
      expect(typeGroup().querySelector('legend')?.textContent?.trim()).toBe(
        'Reparto entre los tipos que genera la IA (%)',
      );
      expect(typeGroup().querySelector('#type-hint')?.textContent?.trim()).toBe(
        'La IA genera estos 9 tipos de pregunta. Los demás tipos del banco (las calculadas, las de arrastrar y el emparejamiento aleatorio) no se generan: los creás a mano desde el banco de preguntas.',
      );
    });

    it('offers the nine generated types, with the names of the bank (T07, 2026-10-23)', () => {
      const labels = fixture.debugElement
        .queryAll(By.directive(GenericInput))
        .filter(element => typeGroup().contains(element.nativeElement as Node))
        .map(element => (element.componentInstance as GenericInput).label());

      expect(labels).toEqual([
        'Opción múltiple',
        'Verdadero o falso',
        'Respuesta corta',
        'Respuesta abierta',
        'Emparejamiento',
        'Ordenamiento',
        'Palabra faltante',
        'Numérica',
        'Respuestas anidadas (Cloze)',
      ]);
    });

    it('edits the share of a new type', () => {
      inputLabelled('Respuestas anidadas (Cloze)').value.set('10');
      fixture.detectChanges();

      expect(fixture.componentInstance.value().typePercent.cloze).toBe(10);
      expect(text()).toContain('Suma: 110 %');
    });

    it('describes the group with the help and the sum, and adds the error when there is one', () => {
      expect(typeGroup().getAttribute('aria-describedby')).toBe('type-hint type-sum');

      fixture.componentRef.setInput('errors', { typePercent: 'Los tipos deben sumar 100 %.' });
      fixture.detectChanges();

      expect(typeGroup().getAttribute('aria-describedby')).toBe('type-hint type-sum type-error');
    });
  });

  describe('when the page loads a value into it (HU92 CA4, "Ajustar el pedido")', () => {
    const loaded: GenerationFormValue = {
      totalQuestions: 5,
      typePercent: {
        ...EMPTY_TYPE_PERCENT,
        multipleChoice: 40,
        trueFalse: 30,
        shortAnswer: 10,
        openAnswer: 20,
      },
      difficultyPercent: { easy: 20, medium: 50, hard: 30 },
      documents: [
        { documentId: 'doc-1', pageFrom: 2, pageTo: 3 },
        { documentId: 'doc-2', pageFrom: null, pageTo: null },
      ],
      focusTopic: 'normalización',
      instructions: 'Preguntas cortas, sin código.',
    };

    beforeEach(() => {
      fixture.componentRef.setInput('value', loaded);
      fixture.detectChanges();
    });

    const valueOf = (label: string): string => inputLabelled(label).value();

    it('shows every field with the loaded value', () => {
      expect(valueOf('Preguntas a generar')).toBe('5');
      expect(valueOf('Opción múltiple')).toBe('40');
      expect(valueOf('Verdadero o falso')).toBe('30');
      expect(valueOf('Respuesta corta')).toBe('10');
      expect(valueOf('Respuesta abierta')).toBe('20');
      expect(valueOf('Fácil')).toBe('20');
      expect(valueOf('Media')).toBe('50');
      expect(valueOf('Difícil')).toBe('30');
      expect(valueOf('Tema de foco')).toBe('normalización');
      const textarea = fixture.debugElement.query(By.directive(GenericTextarea))
        .componentInstance as GenericTextarea;
      expect(textarea.value()).toBe('Preguntas cortas, sin código.');
      expect(text()).toContain('Suma: 100 %');
    });

    it('checks the loaded documents and shows their page ranges', () => {
      const checkboxes = fixture.debugElement
        .queryAll(By.directive(GenericCheckbox))
        .map(element => element.componentInstance as GenericCheckbox);

      expect(checkboxes.map(checkbox => checkbox.checked())).toEqual([true, true]);
      expect(valueOf('Desde la página (Apuntes.pdf)')).toBe('2');
      expect(valueOf('Hasta la página (Apuntes.pdf)')).toBe('3');
      expect(valueOf('Desde la página (Guia.pdf)')).toBe('');
      expect(valueOf('Hasta la página (Guia.pdf)')).toBe('');
    });

    it('keeps editing and showing the errors of the page on the loaded value', () => {
      inputLabelled('Hasta la página (Apuntes.pdf)').value.set('7');
      fixture.componentRef.setInput('errors', { totalQuestions: 'Pedí entre 1 y 30 preguntas.' });
      fixture.detectChanges();

      expect(fixture.componentInstance.value().documents[0]).toEqual({
        documentId: 'doc-1',
        pageFrom: 2,
        pageTo: 7,
      });
      expect(inputLabelled('Preguntas a generar').error()).toBe('Pedí entre 1 y 30 preguntas.');
    });
  });

  it('shows the error of each field it receives', () => {
    fixture.componentRef.setInput('errors', {
      documents: 'Elegí al menos un documento del material del curso.',
    });
    fixture.detectChanges();

    expect(text()).toContain('Elegí al menos un documento del material del curso.');
  });

  it('says the hand-made field errors in one polite region, not one alert per field', () => {
    fixture.componentRef.setInput('errors', {
      documents: 'Elegí al menos un documento.',
      typePercent: 'Los tipos deben sumar 100 %.',
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[role="alert"]')).toBeNull();
    const summary = host.querySelector('p.visually-hidden[role="status"]');
    expect(summary?.textContent).toContain('Elegí al menos un documento.');
    expect(summary?.textContent).toContain('Los tipos deben sumar 100 %.');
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
      'The AI generates these 9 question types. The other bank types (calculated, drag-and-drop and random matching) are not generated: you create them by hand in the question bank.',
    );
  });
});
