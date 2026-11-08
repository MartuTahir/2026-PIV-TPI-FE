import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { elementOf, textOf } from '../../../../../testing/dom.testing';
import { BlankSettings } from '../../data-access/inline-workbench';

import { InlineBlankModalComponent } from './inline-blank-modal.component';

describe('InlineBlankModalComponent', () => {
  let fixture: ComponentFixture<InlineBlankModalComponent>;
  let saved: BlankSettings[];
  let removed: number;
  let closed: number;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [InlineBlankModalComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(InlineBlankModalComponent);
    fixture.componentRef.setInput('number', 2);
    fixture.componentRef.setInput('line', 6);
    fixture.componentRef.setInput('correct', 'a + b');
    fixture.componentRef.setInput('alternatives', ['a - b']);
    fixture.componentRef.setInput('open', true);
    saved = [];
    removed = 0;
    closed = 0;
    fixture.componentInstance.saved.subscribe(settings => saved.push(settings));
    fixture.componentInstance.removed.subscribe(() => removed++);
    fixture.componentInstance.closed.subscribe(() => closed++);
    fixture.detectChanges();
  });

  const buttonWithText = (text: string): HTMLButtonElement => {
    const button = Array.from(elementOf(fixture).querySelectorAll('button')).find(candidate =>
      candidate.textContent?.includes(text),
    );
    if (!button) throw new Error(`No button with text ${text}`);
    return button;
  };

  const textarea = (): HTMLTextAreaElement => {
    const field = elementOf(fixture).querySelector('textarea');
    if (!field) throw new Error('No textarea');
    return field;
  };

  it('shows the blank, where it is and what it saved', () => {
    const text = textOf(fixture);

    expect(text).toContain('Configurar el hueco 2');
    expect(text).toContain('Solo lo ves vos · línea 6');
    expect(text).toContain('Opciones incorrectas');
    expect(elementOf(fixture).querySelector<HTMLInputElement>('input')?.value).toBe('a + b');
    expect(textarea().value).toBe('a - b');
  });

  it('saves the wrong options one per line, without repeats or the correct answer', () => {
    textarea().value = 'a - b\n\na * b\na - b\na + b';
    textarea().dispatchEvent(new Event('input'));
    buttonWithText('Guardar').click();

    expect(saved).toEqual([{ correct: 'a + b', alternatives: ['a - b', 'a * b'] }]);
  });

  it('refuses an options blank without a wrong option and says it on the field', () => {
    textarea().value = 'a + b';
    textarea().dispatchEvent(new Event('input'));
    buttonWithText('Guardar').click();
    fixture.detectChanges();

    expect(saved).toEqual([]);
    expect(textOf(fixture)).toContain(
      'Agregá al menos una opción incorrecta distinta de la correcta.',
    );
  });

  it('refuses an empty correct answer and accepts a written blank without alternatives', () => {
    fixture.componentRef.setInput('mode', 'FREE_TEXT');
    fixture.detectChanges();
    const input = elementOf(fixture).querySelector<HTMLInputElement>('input');
    if (!input) throw new Error('No input');
    expect(textOf(fixture)).toContain('Otras respuestas aceptadas');

    input.value = '  ';
    input.dispatchEvent(new Event('input'));
    textarea().value = '';
    textarea().dispatchEvent(new Event('input'));
    buttonWithText('Guardar').click();
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('Escribí la respuesta correcta.');

    input.value = 'a+b';
    input.dispatchEvent(new Event('input'));
    buttonWithText('Guardar').click();
    expect(saved).toEqual([{ correct: 'a+b', alternatives: [] }]);
  });

  it('asks before removing the blank, in the same dialog', () => {
    buttonWithText('Eliminar hueco').click();
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('¿Eliminar el hueco 2?');
    expect(textOf(fixture)).toContain('El fragmento vuelve a ser parte del código');
    buttonWithText('Cancelar').click();
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('Configurar el hueco 2');

    buttonWithText('Eliminar hueco').click();
    fixture.detectChanges();
    buttonWithText('Sí, eliminar').click();
    expect(removed).toBe(1);
    expect(saved).toEqual([]);
  });

  it('starts again from the saved values each time it opens', () => {
    textarea().value = 'otra';
    textarea().dispatchEvent(new Event('input'));
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    expect(textarea().value).toBe('a - b');
  });
});
