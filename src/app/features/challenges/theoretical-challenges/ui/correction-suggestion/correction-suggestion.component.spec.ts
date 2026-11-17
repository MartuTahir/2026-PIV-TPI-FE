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
    max = '10,00',
  ): ComponentFixture<CorrectionSuggestionComponent> => {
    const fixture = TestBed.createComponent(CorrectionSuggestionComponent);
    fixture.componentRef.setInput('view', view);
    fixture.componentRef.setInput('max', max);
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
      criteria: [],
      penalties: null,
    });

    expect(text(fixture)).toContain('La IA, con tu rúbrica:');
    expect(text(fixture)).toContain('No cumple la rúbrica');
    expect(text(fixture)).toContain('sugiere 1,00 / 10');
    expect(text(fixture)).toContain('Menciona el orden pero no la búsqueda.');
    expect(text(fixture)).toContain('Solo la ves vos');
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-disclosure')).toBeNull();
  });

  describe('breakdown by criterion (D24 T-R3)', () => {
    const withCriteria = (): Extract<SuggestionView, { kind: 'rubric' }> => ({
      kind: 'rubric',
      met: true,
      points: '6,00',
      justification: 'Define bien, sin ejemplo.',
      criteria: [
        {
          key: 'concepto',
          name: 'Concepto',
          weight: '60',
          score: '100',
          justification: 'Lo define.',
        },
        { key: 'ejemplo', name: 'Ejemplo', weight: '40', score: '0', justification: 'No da uno.' },
      ],
      penalties: null,
    });

    it('shows one row per criterion with its name, weight, score and justification', () => {
      const fixture = render(withCriteria());
      const host = fixture.nativeElement as HTMLElement;
      const rows = Array.from(host.querySelectorAll('.criterion')).map(
        row => row.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      );

      expect(host.querySelector('.criteria-title')?.textContent).toContain('Desglose por criterio');
      expect(rows).toEqual([
        'Concepto peso 60 % · logra 100 % Lo define.',
        'Ejemplo peso 40 % · logra 0 % No da uno.',
      ]);
    });

    it('keeps the total the service suggested, without adding the rows again', () => {
      expect(text(render(withCriteria()))).toContain('sugiere 6,00 / 10');
    });

    it('names the list by its title, for screen readers', () => {
      const host = render(withCriteria()).nativeElement as HTMLElement;
      const section = host.querySelector('section.criteria');
      const title = host.querySelector('.criteria-title');

      expect(section?.getAttribute('aria-labelledby')).toBe(title?.id);
      expect(title?.id).toBeTruthy();
    });

    it('shows no breakdown for a rubric of one text', () => {
      const host = render({ ...withCriteria(), criteria: [] }).nativeElement as HTMLElement;

      expect(host.querySelector('.criteria')).toBeNull();
    });
  });

  describe('penalties', () => {
    const withPenalties = (floored = false): Extract<SuggestionView, { kind: 'rubric' }> => ({
      kind: 'rubric',
      met: false,
      points: floored ? '0,00' : '4,00',
      justification: 'Explica bien, pero pega código.',
      criteria: [],
      penalties: {
        rubricPoints: floored ? '2,00' : '7,00',
        floored,
        rows: [
          {
            key: 'sin_codigo',
            name: 'Sin código',
            weight: '30',
            breach: '100',
            points: '3,00',
            applied: true,
            justification: 'Pega un bloque de código.',
          },
          {
            key: 'extension',
            name: 'Extensión',
            weight: '10',
            breach: '0',
            points: '0,00',
            applied: false,
            justification: 'Es breve.',
          },
        ],
      },
    });

    it('shows what the rubric gave, each penalty and the final points', () => {
      const host = render(withPenalties()).nativeElement as HTMLElement;
      const section = host.querySelector('section.penalties');
      const rows = Array.from(section?.querySelectorAll('.criterion') ?? []).map(
        row => row.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      );

      expect(section?.textContent).toContain('Por la rúbrica: 7,00 / 10');
      expect(rows).toEqual([
        'Sin código descuenta 3,00 (no cumple el 100 % · hasta 30 %) Pega un bloque de código.',
        'Extensión cumple · no descuenta Es breve.',
      ]);
      expect(section?.textContent).toContain('Puntaje final: 4,00 / 10');
      expect(section?.textContent).not.toContain('no baja de 0');
    });

    it('says the score does not go below 0 when the penalties take off more than the rubric gave', () => {
      expect(text(render(withPenalties(true)))).toContain('el puntaje no baja de 0');
    });

    it('names the penalties by their title, for screen readers', () => {
      const host = render(withPenalties()).nativeElement as HTMLElement;
      const section = host.querySelector('section.penalties');
      const title = section?.querySelector('.criteria-title');

      expect(title?.textContent).toContain('Penalizaciones');
      expect(section?.getAttribute('aria-labelledby')).toBe(title?.id);
    });

    it('shows no penalties when the question has none', () => {
      const host = render({ ...withPenalties(), penalties: null }).nativeElement as HTMLElement;

      expect(host.querySelector('.penalties')).toBeNull();
    });
  });

  it('shows the found and the missing terms of a suggestion by key terms', () => {
    const fixture = render({
      kind: 'terms',
      correct: true,
      points: '2,50',
      matchedTerms: ['pila'],
      missingTerms: ['cola'],
      aiFailed: false,
    });

    expect(text(fixture)).toContain('Por términos clave:');
    expect(text(fixture)).toContain('Correcta');
    expect(text(fixture)).toContain('Encontrados:');
    expect(text(fixture)).toContain('pila');
    expect(text(fixture)).toContain('Faltan:');
    expect(text(fixture)).toContain('cola');
    expect(text(fixture)).not.toContain('La IA no pudo corregir');
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-callout')).toBeNull();
  });

  it('warns that the AI failed above a suggestion by key terms that is a fallback', () => {
    const fixture = render({
      kind: 'terms',
      correct: false,
      points: '1,00',
      matchedTerms: [],
      missingTerms: ['cola'],
      aiFailed: true,
    });
    const callout = (fixture.nativeElement as HTMLElement).querySelector('generic-callout');

    expect(callout?.textContent).toContain(
      'La IA no pudo corregir esta respuesta. Esta sugerencia es por términos clave: revisala antes de poner la nota.',
    );
    expect(callout?.getAttribute('tone')).toBe('warning');
    expect(text(fixture)).toContain('Por términos clave:');
    expect(text(fixture)).toContain('Incorrecta');
  });

  it('says in one line why there is no usable suggestion', () => {
    expect(text(render({ kind: 'unavailable' }))).toContain(
      'La IA no pudo corregir esta respuesta. Corregila a mano.',
    );
    expect(text(render({ kind: 'requested' }))).toContain('todavía se está preparando');
    expect(text(render({ kind: 'noMaterial' }))).toContain('Sin material para sugerir');
    expect(text(render({ kind: 'review' }))).toContain('La IA no pudo decidir: revisala vos.');
  });

  describe('denominator is the maximum of the question (not the scale)', () => {
    // The back sends the suggested points already in the question's points: 33,34 of 50.
    const rubric = (points: string): SuggestionView => ({
      kind: 'rubric',
      met: true,
      points,
      justification: null,
      criteria: [],
      penalties: null,
    });

    it('divides a 50-point question by 50,00, not by the scale', () => {
      const text50 = text(render(rubric('33,34'), false, '50,00'));

      expect(text50).toContain('sugiere 33,34 / 50,00');
      expect(text50).not.toContain('/ 100');
    });

    it('keeps the maximum of a 100-point question', () => {
      expect(text(render(rubric('33,34'), false, '100,00'))).toContain('sugiere 33,34 / 100,00');
    });

    it('divides the penalties and the final points by the same maximum', () => {
      const fixture = render(
        {
          kind: 'rubric',
          met: false,
          points: '20,00',
          justification: null,
          criteria: [],
          penalties: {
            rubricPoints: '30,00',
            floored: false,
            rows: [],
          },
        },
        false,
        '50,00',
      );
      const section = (fixture.nativeElement as HTMLElement).querySelector('section.penalties');

      expect(section?.textContent).toContain('Por la rúbrica: 30,00 / 50,00');
      expect(section?.textContent).toContain('Puntaje final: 20,00 / 50,00');
    });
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
