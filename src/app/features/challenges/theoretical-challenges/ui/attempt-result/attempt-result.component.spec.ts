import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { describe, expect, it, beforeEach } from 'vitest';

import {
  AttemptResult,
  AttemptResultStatus,
  StudentQuestion,
} from '../../data-access/student-attempt.models';

import { AttemptResultComponent, outcomeOf, toResultRows } from './attempt-result.component';

const i18n = spanishI18n();

describe('AttemptResultComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  let fixture: ComponentFixture<AttemptResultComponent>;

  const question = (itemVersionId: number, statement: string): StudentQuestion => ({
    itemVersionId,
    statement,
    type: 'MULTIPLE_CHOICE',
    points: 25,
    payload: {},
  });

  const QUESTIONS = [
    question(10, 'Pregunta uno'),
    question(20, 'Pregunta dos'),
    question(30, 'Pregunta tres'),
    question(40, 'Pregunta cuatro'),
  ];

  const result = (
    status: AttemptResultStatus,
    overrides: Partial<AttemptResult> = {},
  ): AttemptResult => ({
    attemptId: 'a-1',
    status,
    submitted: status !== 'OPEN' && status !== 'DEADLINE_PASSED',
    correction: 'IMMEDIATE',
    grade: null,
    submittedAt: null,
    items: [],
    manuallyAdjusted: false,
    ...overrides,
  });

  /** Escenario 1: 3 of 4 questions right. */
  const GRADED = result('GRADED', {
    grade: 75,
    items: [
      { itemVersionId: 40, pointsObtained: 0, pointsPossible: 25 },
      { itemVersionId: 10, pointsObtained: 25, pointsPossible: 25 },
      { itemVersionId: 30, pointsObtained: 25, pointsPossible: 25 },
      { itemVersionId: 20, pointsObtained: 25, pointsPossible: 25 },
    ],
  });

  const render = (value: AttemptResult): HTMLElement => {
    fixture = TestBed.createComponent(AttemptResultComponent);
    fixture.componentRef.setInput('result', value);
    fixture.componentRef.setInput('questions', QUESTIONS);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  it('shows the rewards beside the grade, with the coins and a heading', () => {
    const el = render(GRADED);
    fixture.componentRef.setInput('reward', {
      kind: 'settled',
      coins: 50,
      lives: 0,
      adjusted: false,
    });
    fixture.detectChanges();

    const row = el.querySelector('.grade-row');
    expect(row?.querySelector('.grade')).not.toBeNull();
    expect(row?.querySelector('.heading')?.textContent?.trim()).toBe('Recompensas:');
    expect(row?.querySelector('.chip-coins strong')?.textContent?.trim()).toBe('+50');
    expect(row?.querySelector('.chip-coins generic-icon')).not.toBeNull();
  });

  it('shows no reward box when there is no settlement step yet', () => {
    const el = render(GRADED);

    expect(el.querySelector('.grade-row .reward')).toBeNull();
  });

  it('shows the code of a question as a code block in the detail, never as a raw fence', () => {
    fixture = TestBed.createComponent(AttemptResultComponent);
    fixture.componentRef.setInput('result', GRADED);
    fixture.componentRef.setInput('questions', [
      question(10, '¿Qué imprime?\n\n```java\nprint(6);\n```'),
      ...QUESTIONS.slice(1),
    ]);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('.result-list generic-code-block')).not.toBeNull();
    expect(host.textContent).not.toContain('```');
  });

  describe('without the detail (HU74)', () => {
    const renderWithoutDetail = (value: AttemptResult): HTMLElement => {
      fixture = TestBed.createComponent(AttemptResultComponent);
      fixture.componentRef.setInput('result', value);
      fixture.componentRef.setInput('questions', QUESTIONS);
      fixture.componentRef.setInput('detail', false);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };

    it('shows the grade but not the list of questions, until the student asks for it', () => {
      const host = renderWithoutDetail(GRADED);

      expect(text(host)).toContain('Tu nota');
      expect(host.querySelector('.result-list')).toBeNull();
      expect(text(host)).not.toContain('preguntas correctas');
    });

    it('shows the list of questions by default', () => {
      expect(render(GRADED).querySelector('.result-list')).not.toBeNull();
    });
  });

  describe('states without a grade (CA3)', () => {
    it('shows nothing while the attempt is open', () => {
      expect(text(render(result('OPEN')))).toBe('');
    });

    it('shows "Pendiente de corrección" once the deadline passed, and that it can still be submitted', () => {
      const shown = text(render(result('DEADLINE_PASSED')));

      expect(shown).toContain('Pendiente de corrección');
      expect(shown).toContain('entregá ahora');
      expect(shown).not.toContain('Tu nota');
    });

    it('shows "En corrección por el profesor" while a professor grades it', () => {
      const shown = text(render(result('UNDER_REVIEW', { correction: 'DEFERRED' })));

      expect(shown).toContain('En corrección por el profesor');
      expect(shown).not.toContain('Tu nota');
    });

    it('tells an attempt submitted without answers apart, without a grade', () => {
      const shown = text(render(result('NO_ANSWERS')));

      expect(shown).toContain('Entregado sin respuestas');
      expect(shown).not.toContain('Tu nota');
    });

    it('HU82 CA8: explains that the professor did not grade in time and the attempt closed without a grade', () => {
      const shown = text(render(result('CORRECTION_EXPIRED', { correction: 'DEFERRED' })));

      expect(shown).toContain('Venció el plazo de corrección');
      expect(shown).toContain('sin nota');
      expect(shown).not.toContain('Tu nota');
    });
  });

  describe('graded attempt (CA2, Escenario 1)', () => {
    it('shows partial scores and switches to the final grade after manual correction (HU33)', () => {
      const host = render(
        result('UNDER_REVIEW', {
          correction: 'DEFERRED',
          items: [
            { itemVersionId: 10, pointsObtained: 25, pointsPossible: 25 },
            { itemVersionId: 20, pointsObtained: null, pointsPossible: 25 },
          ],
        }),
      );

      expect(text(host)).toContain('En corrección');
      expect(text(host)).toContain('Corrección parcial');
      expect(text(host)).toContain('Pendiente de corrección');
      expect(text(host)).not.toContain('Incorrecta');
      expect(host.querySelector('.grade')).toBeNull();
      expect(host.querySelector('.summary')).toBeNull();

      fixture.componentRef.setInput('result', GRADED);
      fixture.detectChanges();
      expect(text(host)).toContain('Tu nota: 75,00 / 100');
      expect(text(host)).not.toContain('En corrección');
    });

    it('names the grade as adjusted by the professor when the result says so (10.6)', () => {
      expect(text(render(result('GRADED', { grade: 75, manuallyAdjusted: true })))).toContain(
        'Nota ajustada por el profesor',
      );
    });

    it('does not name the grade as adjusted when the professor did not set it by hand (10.6)', () => {
      expect(text(render(GRADED))).not.toContain('Nota ajustada por el profesor');
    });

    it('shows the grade with two decimals', () => {
      expect(text(render(GRADED))).toContain('Tu nota: 75,00 / 100');
    });

    it('lists every question in the order the student saw them, with its points', () => {
      const host = render(GRADED);
      const rows = Array.from(host.querySelectorAll('.result-row')).map(row =>
        ['.outcome-icon', '.statement', '.outcome-label', '.points'].map(
          part => row.querySelector(part)?.textContent?.trim() ?? '',
        ),
      );

      expect(rows).toEqual([
        ['✓', '1. Pregunta uno', 'Correcta', '25,00 / 25,00 pts'],
        ['✓', '2. Pregunta dos', 'Correcta', '25,00 / 25,00 pts'],
        ['✓', '3. Pregunta tres', 'Correcta', '25,00 / 25,00 pts'],
        ['✗', '4. Pregunta cuatro', 'Incorrecta', '0,00 / 25,00 pts'],
      ]);
      expect(text(host)).toContain('3 de 4 preguntas correctas');
    });

    it('tells each outcome with text, not only with the icon color', () => {
      const host = render(GRADED);

      for (const row of Array.from(host.querySelectorAll('.result-row'))) {
        expect(row.querySelector('.outcome-icon')?.getAttribute('aria-hidden')).toBe('true');
        expect(row.querySelector('.outcome-label')?.textContent?.trim()).not.toBe('');
      }
    });
  });

  describe('grade scale of 10 (HU71, CA5)', () => {
    it('shows the grade and the points divided by 10', () => {
      const host = render({ ...GRADED, gradeScale: 10 });

      expect(text(host)).toContain('Tu nota: 7,50 / 10');
      expect(
        Array.from(host.querySelectorAll('.result-row .points')).map(points =>
          points.textContent?.trim(),
        ),
      ).toEqual(['2,50 / 2,50 pts', '2,50 / 2,50 pts', '2,50 / 2,50 pts', '0,00 / 2,50 pts']);
    });

    it('rounds 87,55 up to 8,76 (escenario 3)', () => {
      expect(text(render({ ...GRADED, grade: 87.55, gradeScale: 10 }))).toContain(
        'Tu nota: 8,76 / 10',
      );
    });

    it('shows a zero grade as 0,00 (D16)', () => {
      expect(text(render({ ...GRADED, grade: 0, gradeScale: 10 }))).toContain('Tu nota: 0,00 / 10');
    });

    it('stays on 100 when the result carries no scale (CA3)', () => {
      expect(text(render({ ...GRADED, gradeScale: undefined }))).toContain('Tu nota: 75,00 / 100');
    });

    it('shows a penalty divided by 10, with its sign', () => {
      const [row] = toResultRows(
        i18n,
        [{ itemVersionId: 10, pointsObtained: -5, pointsPossible: 25 }],
        QUESTIONS,
        10,
      );

      expect(row.pointsLabel).toBe('-0,50 / 2,50');
    });
  });

  describe('helpers', () => {
    it('classifies full, partial, zero and penalized points', () => {
      expect(outcomeOf({ itemVersionId: 1, pointsObtained: 10, pointsPossible: 10 })).toBe(
        'correct',
      );
      expect(outcomeOf({ itemVersionId: 1, pointsObtained: 4, pointsPossible: 10 })).toBe(
        'partial',
      );
      expect(outcomeOf({ itemVersionId: 1, pointsObtained: 0, pointsPossible: 10 })).toBe(
        'incorrect',
      );
      expect(outcomeOf({ itemVersionId: 1, pointsObtained: -2.5, pointsPossible: 10 })).toBe(
        'penalized',
      );
    });

    it('still lists a graded question missing from the view, at the end', () => {
      const rows = toResultRows(
        i18n,
        [
          { itemVersionId: 99, pointsObtained: 5, pointsPossible: 10 },
          { itemVersionId: 10, pointsObtained: 10, pointsPossible: 10 },
        ],
        QUESTIONS,
      );

      expect(rows.map(row => [row.position, row.statement, row.outcome])).toEqual([
        [1, 'Pregunta uno', 'correct'],
        [2, 'Pregunta', 'partial'],
      ]);
    });

    it('shows a penalized question with its negative points', () => {
      const [row] = toResultRows(
        i18n,
        [{ itemVersionId: 10, pointsObtained: -5, pointsPossible: 25 }],
        QUESTIONS,
      );

      expect(row.outcomeLabel).toBe('Incorrecta, con penalización');
      expect(row.pointsLabel).toBe('-5,00 / 25,00');
    });
  });
});
