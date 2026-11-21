import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { KeyTerm, MAX_KEY_TERMS, MAX_SYNONYMS } from '../../data-access/corrector-inputs.models';

import { KeyTermsEditorComponent } from './key-terms-editor.component';

describe('KeyTermsEditorComponent', () => {
  let fixture: ComponentFixture<KeyTermsEditorComponent>;
  let saved: KeyTerm[][];
  let cancelled: number;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const buttons = (text: string): HTMLButtonElement[] =>
    Array.from(host().querySelectorAll('button')).filter(button =>
      button.textContent?.trim().includes(text),
    );
  const click = (text: string, index = 0): void => {
    buttons(text)[index].click();
    fixture.detectChanges();
  };
  const inputs = (): HTMLInputElement[] => Array.from(host().querySelectorAll('input'));
  const type = (input: HTMLInputElement, value: string): void => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  };
  const termInput = (): HTMLInputElement => inputs().at(-1)!;
  const save = (): KeyTerm[] => {
    click('Aplicar a todas las entregas');
    return saved.at(-1)!;
  };

  const start = (initial: KeyTerm[], own = false): void => {
    fixture.componentRef.setInput('initial', initial);
    fixture.componentRef.setInput('own', own);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(KeyTermsEditorComponent);
    saved = [];
    cancelled = 0;
    fixture.componentInstance.saved.subscribe(terms => saved.push(terms));
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
  });

  it('shows the starting terms and says where they come from', () => {
    start([{ term: 'interceptor', synonyms: ['middleware'] }]);

    expect(host().textContent).toContain('interceptor');
    expect(host().textContent).toContain('middleware');
    expect(host().textContent).toContain('Son los términos que usó la corrección');

    start([{ term: 'interceptor', synonyms: [] }], true);
    expect(host().textContent).toContain('Son los términos que guardaste');
  });

  it('removes a term and saves the rest', () => {
    start([
      { term: 'signal', synonyms: [] },
      { term: 'aplicación', synonyms: [] },
    ]);

    click('Quitar', 1);

    expect(save()).toEqual([{ term: 'signal', synonyms: [] }]);
  });

  it('adds a typed term once, trimmed and without repeating another', () => {
    start([{ term: 'Signal', synonyms: [] }]);

    type(termInput(), '  computed  ');
    click('Agregar término');
    type(termInput(), 'signal');
    click('Agregar término');
    type(termInput(), '   ');

    expect(buttons('Agregar término')[0].disabled).toBe(true);
    expect(save()).toEqual([
      { term: 'Signal', synonyms: [] },
      { term: 'computed', synonyms: [] },
    ]);
  });

  it('adds a term with Enter', () => {
    start([]);
    expect(host().textContent).toContain('No hay términos');

    type(termInput(), 'effect');
    termInput().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();

    expect(save()).toEqual([{ term: 'effect', synonyms: [] }]);
  });

  it('adds and removes synonyms, without the term itself or repeated ones', () => {
    start([{ term: 'interceptor', synonyms: ['middleware'] }]);
    const synonymInput = (): HTMLInputElement => inputs()[0];

    type(synonymInput(), 'filtro');
    click('Agregar sinónimo');
    type(synonymInput(), 'Interceptor');
    click('Agregar sinónimo');
    type(synonymInput(), 'MIDDLEWARE');
    click('Agregar sinónimo');

    expect(save()).toEqual([{ term: 'interceptor', synonyms: ['middleware', 'filtro'] }]);

    // The second "Quitar" is the one of the first synonym.
    click('Quitar', 1);
    expect(save()).toEqual([{ term: 'interceptor', synonyms: ['filtro'] }]);
  });

  it('stops at the most synonyms a term takes', () => {
    const synonyms = Array.from({ length: MAX_SYNONYMS }, (_, i) => `s${i}`);
    start([{ term: 'term', synonyms }]);

    type(inputs()[0], 'otro');
    click('Agregar sinónimo');

    expect(save()[0].synonyms).toHaveLength(MAX_SYNONYMS);
  });

  it('stops at the most terms a question takes', () => {
    start(Array.from({ length: MAX_KEY_TERMS }, (_, i) => ({ term: `t${i}`, synonyms: [] })));

    expect(termInput().disabled).toBe(true);
    expect(host().textContent).toContain('Llegaste al máximo de 50 términos.');
  });

  it('caps what can be typed at the longest term the corrector takes', () => {
    start([]);

    expect(termInput().maxLength).toBe(100);
  });

  it('does not change the starting terms while editing', () => {
    const initial = [{ term: 'signal', synonyms: ['señal'] }];
    start(initial);

    type(inputs()[0], 'otra');
    click('Agregar sinónimo');
    click('Quitar', 0);

    expect(initial).toEqual([{ term: 'signal', synonyms: ['señal'] }]);
  });

  it('cancels, and blocks every action while saving', () => {
    start([{ term: 'signal', synonyms: [] }]);
    click('Cancelar');
    expect(cancelled).toBe(1);

    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();

    expect(buttons('Guardando...')).toHaveLength(1);
    expect(buttons('Cancelar')[0].disabled).toBe(true);
    expect(buttons('Quitar')[0].disabled).toBe(true);
  });

  it('shows why the save failed', () => {
    start([]);
    fixture.componentRef.setInput('error', 'Revisá la conexión y volvé a intentarlo.');
    fixture.detectChanges();

    expect(host().textContent).toContain('No se pudieron guardar los términos');
    expect(host().textContent).toContain('Revisá la conexión');
  });
});
