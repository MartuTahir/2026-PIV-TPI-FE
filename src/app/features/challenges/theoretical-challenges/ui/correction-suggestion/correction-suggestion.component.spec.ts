import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { SuggestionView } from '../../data-access/correction-suggestion.rules';
import { CorrectionSuggestionComponent } from './correction-suggestion.component';

describe('CorrectionSuggestionComponent (HU123)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  const render = (
    view: SuggestionView,
    suspect = false,
  ): ComponentFixture<CorrectionSuggestionComponent> => {
    const fixture = TestBed.createComponent(CorrectionSuggestionComponent);
    fixture.componentRef.setInput('view', view);
    fixture.componentRef.setInput('scale', 10);
    fixture.componentRef.setInput('suspect', suspect);
    fixture.detectChanges();
    return fixture;
  };

  const text = (fixture: ComponentFixture<CorrectionSuggestionComponent>): string =>
    (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('shows the rubric verdict as text, the points on the scale and the whole justification, in sight', () => {
    const fixture = render({
      kind: 'rubric',
      met: false,
      points: '1,00',
      justification: 'Menciona el orden pero no la búsqueda.',
    });

    expect(text(fixture)).toContain('La IA, con tu rúbrica:');
    expect(text(fixture)).toContain('No cumple la rúbrica');
    expect(text(fixture)).toContain('sugiere 1,00 / 10');
    expect(text(fixture)).toContain('Menciona el orden pero no la búsqueda.');
    expect(text(fixture)).toContain('Solo la ves vos');
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-disclosure')).toBeNull();
  });

  it('shows the found and the missing terms of a suggestion by key terms', () => {
    const fixture = render({
      kind: 'terms',
      correct: true,
      points: '2,50',
      matchedTerms: ['pila'],
      missingTerms: ['cola'],
    });

    expect(text(fixture)).toContain('Por términos clave:');
    expect(text(fixture)).toContain('Correcta');
    expect(text(fixture)).toContain('Encontrados:');
    expect(text(fixture)).toContain('pila');
    expect(text(fixture)).toContain('Faltan:');
    expect(text(fixture)).toContain('cola');
  });

  it('says in one line why there is no usable suggestion', () => {
    expect(text(render({ kind: 'unavailable' }))).toContain(
      'La IA no pudo corregir esta respuesta. Corregila a mano.',
    );
    expect(text(render({ kind: 'requested' }))).toContain('todavía se está preparando');
    expect(text(render({ kind: 'noMaterial' }))).toContain('Sin material para sugerir');
    expect(text(render({ kind: 'review' }))).toContain('La IA no pudo decidir: revisala vos.');
  });

  it('shows nothing for an answer without a suggestion', () => {
    expect(text(render({ kind: 'none' })).trim()).toBe('');
  });

  it('warns about a suspicious answer on top of the suggestion', () => {
    const fixture = render({ kind: 'review' }, true);

    expect(text(fixture)).toContain('Respuesta sospechosa');
    expect(text(fixture)).toContain('La IA no pudo decidir');
  });
});
