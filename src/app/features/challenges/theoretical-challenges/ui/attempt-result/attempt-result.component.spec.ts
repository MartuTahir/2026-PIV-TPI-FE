import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { RegionalFormatService } from '../../../../../core/format';
import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';
import {
  AttemptFacts,
  AttemptSettlementDetails,
  AttemptSettlementStep,
} from '../../data-access/attempt-settlement.service';
import { AttemptResult, AttemptResultStatus } from '../../data-access/student-attempt.models';

import { AttemptResultComponent } from './attempt-result.component';

const i18n = spanishI18n();

describe('AttemptResultComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        {
          provide: RegionalFormatService,
          useValue: { dateTime: (value: string): string => `<${value}>` },
        },
      ],
    });
  });

  let fixture: ComponentFixture<AttemptResultComponent>;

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

  /** 3 of 4 questions right: grade 75. */
  const GRADED = result('GRADED', {
    grade: 75,
    submittedAt: '2026-10-27T09:58:00Z',
    items: [
      { itemVersionId: 40, pointsObtained: 0, pointsPossible: 25 },
      { itemVersionId: 10, pointsObtained: 25, pointsPossible: 25 },
      { itemVersionId: 30, pointsObtained: 25, pointsPossible: 25 },
      { itemVersionId: 20, pointsObtained: 25, pointsPossible: 25 },
    ],
  });

  const facts = (overrides: Partial<AttemptFacts> = {}): AttemptFacts => ({
    verdict: 'passed',
    attemptNumber: 2,
    submittedAt: '2026-10-27T09:58:00Z',
    durationSeconds: 754,
    ...overrides,
  });

  const details = (
    overrides: Partial<AttemptSettlementDetails> = {},
  ): AttemptSettlementDetails => ({
    facts: facts(),
    lifeOutcome: 'unchanged',
    items: [],
    itemsUnavailable: false,
    livesNow: 3,
    maxLives: 3,
    ...overrides,
  });

  const render = (
    value: AttemptResult,
    reward: AttemptSettlementStep | null = null,
  ): HTMLElement => {
    fixture = TestBed.createComponent(AttemptResultComponent);
    fixture.componentRef.setInput('result', value);
    fixture.componentRef.setInput('reward', reward);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  describe('the attempt column', () => {
    const passed: AttemptSettlementStep = {
      kind: 'settled',
      coins: 50,
      lives: 0,
      xp: 12,
      adjusted: false,
      ...details(),
    };

    it('shows the grade with two decimals and how many questions were right', () => {
      const host = render(GRADED, passed);

      expect(text(host)).toContain('Tu nota: 75,00 / 100');
      expect(text(host)).toContain('3 de 4 preguntas correctas');
    });

    it('shows a green "Aprobado" badge with an icon and text for a passed attempt', () => {
      const host = render(GRADED, passed);
      const badge = host.querySelector('.head generic-badge');

      expect(badge?.textContent?.trim()).toContain('Aprobado');
      expect(badge?.querySelector('generic-icon')).not.toBeNull();
    });

    it('shows "Desaprobado" with its own icon for a failed attempt', () => {
      const host = render(GRADED, {
        kind: 'nothing',
        ...details({ facts: facts({ verdict: 'failed' }), lifeOutcome: 'unknown' }),
      });
      const badge = host.querySelector('.head generic-badge');

      expect(badge?.textContent?.trim()).toContain('Desaprobado');
      expect(badge?.querySelector('generic-icon')).not.toBeNull();
    });

    it('draws no badge while Motor gives no verdict', () => {
      const host = render(GRADED, {
        kind: 'settled',
        coins: 0,
        lives: 0,
        xp: 5,
        adjusted: false,
        ...details({ facts: facts({ verdict: null }) }),
      });

      expect(host.querySelector('.head generic-badge')).toBeNull();
    });

    it('shows the attempt number, the delivery time and the duration', () => {
      const host = render(GRADED, passed);

      expect(text(host)).toContain('Nº de intento: 2');
      expect(text(host)).toContain('Fecha de entrega: <2026-10-27T09:58:00Z>');
      expect(text(host)).toContain('Duración: 12 min 34 s');
    });

    it('puts the verdict badge on the same line as "Resultado"', () => {
      const head = render(GRADED, passed).querySelector('.head');

      expect(head?.querySelector('h2')?.textContent?.trim()).toBe('Resultado');
      expect(head?.querySelector('generic-badge')?.textContent).toContain('Aprobado');
    });

    it('shows the grade over the top of its scale, as a grade and not as points', () => {
      const grade = render(GRADED, passed).querySelector('.grade');

      expect(grade?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Tu nota: 75,00 / 100');
      expect(grade?.textContent).not.toContain('pts');
    });

    it('shows the grade in a scale of 10', () => {
      const grade = render({ ...GRADED, gradeScale: 10 }, passed).querySelector('.grade');

      expect(grade?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Tu nota: 7,50 / 10');
    });

    it('lists the attempt number last, after the duration', () => {
      const facts = Array.from(render(GRADED, passed).querySelectorAll('.facts li')).map(li =>
        li.textContent?.trim(),
      );

      expect(facts).toEqual([
        'Fecha de entrega: <2026-10-27T09:58:00Z>',
        'Duración: 12 min 34 s',
        'Nº de intento: 2',
      ]);
    });

    it('titles only the card: the attempt column has none and the rewards add one heading for the items', () => {
      const host = render(GRADED, passed);
      const headings = [...host.querySelectorAll('h1, h2, h3, h4, h5, h6')];

      // "Resultado" (h2), then the items of the rewards (h3): no level is skipped. The resources
      // and each item are not headings.
      expect(headings[0]?.tagName).toBe('H2');
      expect(headings.slice(1).every(heading => heading.tagName === 'H3')).toBe(true);
      expect(headings.slice(1).every(heading => heading.closest('app-attempt-reward'))).toBe(true);
      expect(
        host.querySelector('.column.attempt h2, .column.attempt h3, .column.attempt h4'),
      ).toBeNull();
      expect(text(host)).not.toContain('Tu intento');
    });

    it('tolerates a null attempt number (recovery and LLM attempts)', () => {
      const host = render(GRADED, {
        kind: 'settled',
        coins: 50,
        lives: 0,
        xp: 12,
        adjusted: false,
        ...details({ facts: facts({ attemptNumber: null }) }),
      });

      expect(text(host)).not.toContain('Nº de intento');
      expect(text(host)).toContain('Duración');
    });

    it('keeps the grade and the delivery time of the result when the settlement timed out', () => {
      const host = render(GRADED, { kind: 'timeout' });

      expect(text(host)).toContain('Tu nota: 75,00 / 100');
      expect(text(host)).toContain('<2026-10-27T09:58:00Z>');
      expect(host.querySelector('.head generic-badge')).toBeNull();
    });

    it('keeps the verdict when Accounting timed out after Motor answered', () => {
      const host = render(GRADED, { kind: 'timeout', facts: facts() });

      expect(host.querySelector('.head generic-badge')?.textContent).toContain('Aprobado');
    });

    it('names the grade as adjusted by the professor when the result says so', () => {
      expect(text(render({ ...GRADED, manuallyAdjusted: true }))).toContain(
        'Nota ajustada por el profesor',
      );
      expect(text(render(GRADED))).not.toContain('Nota ajustada por el profesor');
    });
  });

  describe('the rewards column', () => {
    it('shows no column when there is no settlement step (a test attempt)', () => {
      const host = render(GRADED, null);

      expect(host.querySelector('app-attempt-reward')).toBeNull();
      expect(text(host)).toContain('Tu nota');
    });

    it('shows the processing state next to the grade while the rewards are calculated', () => {
      const host = render(GRADED, { kind: 'settling' });

      expect(text(host)).toContain(i18n.t('attemptResult.reward.settling'));
      expect(host.querySelector('app-attempt-reward section')?.getAttribute('aria-busy')).toBe(
        'true',
      );
    });

    it('does not list the questions: that detail is in "Ver mis respuestas"', () => {
      const host = render(GRADED, { kind: 'settling' });

      expect(host.querySelector('ol')).toBeNull();
      expect(host.querySelector('.result-row')).toBeNull();
    });
  });

  describe('grade scale of 10 (HU71)', () => {
    it('shows the grade divided by 10', () => {
      expect(text(render({ ...GRADED, gradeScale: 10 }))).toContain('Tu nota: 7,50 / 10');
    });

    it('rounds 87,55 up to 8,76', () => {
      expect(text(render({ ...GRADED, grade: 87.55, gradeScale: 10 }))).toContain(
        'Tu nota: 8,76 / 10',
      );
    });

    it('stays on 100 when the result carries no scale', () => {
      expect(text(render({ ...GRADED, gradeScale: undefined }))).toContain('Tu nota: 75,00 / 100');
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

    it('shows only the notice while a professor grades it, with no per-question rows', () => {
      const host = render(
        result('UNDER_REVIEW', {
          correction: 'DEFERRED',
          items: [
            { itemVersionId: 10, pointsObtained: 25, pointsPossible: 25 },
            { itemVersionId: 20, pointsObtained: null, pointsPossible: 25 },
          ],
        }),
      );

      expect(text(host)).toContain('En corrección por el profesor');
      expect(text(host)).not.toContain('Tu nota');
      expect(host.querySelector('generic-card')).toBeNull();
      expect(host.querySelector('ol')).toBeNull();
    });

    it('switches to the summary once the professor grades it (HU33)', () => {
      const host = render(result('UNDER_REVIEW', { correction: 'DEFERRED' }));

      fixture.componentRef.setInput('result', GRADED);
      fixture.detectChanges();

      expect(text(host)).toContain('Tu nota: 75,00 / 100');
      expect(text(host)).not.toContain('En corrección');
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
});
