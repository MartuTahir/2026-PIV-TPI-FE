import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import en from '../../../../../../assets/i18n/en.json';
import { I18nPort } from '../../../../../core/i18n';
import { FakeI18nPort, provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { GenericCheckbox, GenericInput, GenericTextarea } from '@2026-p4-fe/ui';

import { DEFAULT_GENERATION_FORM } from '../../data-access/question-generator.rules';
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

    inputLabelled('Desarrollo').value.set('');
    fixture.detectChanges();

    expect(text()).toContain('Suma: 80 %');
    expect(Number.isNaN(fixture.componentInstance.value().typePercent.essay)).toBe(true);
  });

  it('shows the error of each field it receives', () => {
    fixture.componentRef.setInput('errors', {
      documents: 'Elegí al menos un documento del material del curso.',
    });
    fixture.detectChanges();

    expect(text()).toContain('Elegí al menos un documento del material del curso.');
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
  });
});
