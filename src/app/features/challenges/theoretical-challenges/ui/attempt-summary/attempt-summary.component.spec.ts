import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { RegionalFormatService } from '../../../../../core/format';
import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';
import {
  AttemptFacts,
  AttemptSettlementDetails,
  AttemptSettlementStep,
} from '../../data-access/attempt-settlement.service';
import { AttemptItemsView } from '../../data-access/attempt-summary';
import { AttemptResult, AttemptResultStatus } from '../../data-access/student-attempt.models';

import { AttemptSummaryComponent } from './attempt-summary.component';

const i18n = spanishI18n();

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
  attemptNumber: 2,
  submittedAt: '2026-10-27T09:58:00Z',
  durationSeconds: 754,
  courseId: null,
  ...overrides,
});

const details = (overrides: Partial<AttemptSettlementDetails> = {}): AttemptSettlementDetails => ({
  facts: facts(),
  lifeOutcome: 'unchanged',
  livesNow: 3,
  maxLives: 3,
  ...overrides,
});

const PASSED: AttemptSettlementStep = {
  kind: 'settled',
  coins: 50,
  lives: 0,
  xp: 12,
  adjusted: false,
  passed: true,
  verdict: 'passed',
  ...details(),
};

const NO_ITEMS: AttemptItemsView = { consumed: [], pending: false };

describe('AttemptSummaryComponent', () => {
  let fixture: ComponentFixture<AttemptSummaryComponent>;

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

  const render = (
    value: AttemptResult,
    reward: AttemptSettlementStep | null = null,
    items: AttemptItemsView | null = NO_ITEMS,
  ): HTMLElement => {
    fixture = TestBed.createComponent(AttemptSummaryComponent);
    fixture.componentRef.setInput('result', value);
    fixture.componentRef.setInput('reward', reward);
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  describe('the attempt area', () => {
    it('shows the grade with two decimals and how many questions were right', () => {
      const host = render(GRADED, PASSED);

      expect(text(host)).toContain('Nota del intento: 75,00 / 100');
      expect(text(host)).toContain('3 de 4 preguntas correctas (75%)');
    });

    it('says "1 de 1 pregunta correcta" in the singular', () => {
      const host = render(
        {
          ...GRADED,
          grade: 100,
          items: [{ itemVersionId: 1, pointsObtained: 5, pointsPossible: 5 }],
        },
        PASSED,
      );

      expect(text(host)).toContain('1 de 1 pregunta correcta (100%)');
    });

    it('shows a green "Aprobado" badge with an icon and text for a passed attempt', () => {
      const badge = render(GRADED, PASSED).querySelector('.head generic-badge');

      expect(badge?.textContent?.trim()).toContain('Aprobado');
      expect(badge?.querySelector('generic-icon')).not.toBeNull();
    });

    it('shows "Desaprobado" with its own icon for a failed attempt', () => {
      const host = render(GRADED, {
        kind: 'nothing',
        verdict: 'failed',
        ...details({ lifeOutcome: 'unknown' }),
      });
      const badge = host.querySelector('.head generic-badge');

      expect(badge?.textContent?.trim()).toContain('Desaprobado');
      expect(badge?.querySelector('generic-icon')).not.toBeNull();
    });

    it('draws no badge while Motor gives no verdict', () => {
      const host = render(GRADED, { ...PASSED, passed: false, verdict: 'unknown' });

      expect(host.querySelector('.head generic-badge')).toBeNull();
    });

    it('groups the grade, the right answers and the time, and then the number and the date', () => {
      const host = render(GRADED, PASSED);
      const grouped = Array.from(host.querySelectorAll('.column.attempt > p')).map(line =>
        line.textContent?.replace(/\s+/g, ' ').trim(),
      );
      const facts = Array.from(host.querySelectorAll('.facts li')).map(li =>
        li.textContent?.trim(),
      );

      expect(grouped).toEqual([
        'Nota del intento: 75,00 / 100',
        '3 de 4 preguntas correctas (75%)',
        'Tiempo: 12 min 34 s',
      ]);
      // "Nota del intento:" (with its value) and "Tiempo:" stand out in bold, each label apart from its value.
      const labels = Array.from(host.querySelectorAll('.column.attempt > p .label')).map(label =>
        label.textContent?.trim(),
      );
      expect(labels).toEqual(['Nota del intento:', 'Tiempo:']);
      expect(host.querySelector('.grade strong')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
        'Nota del intento: 75,00',
      );
      expect(host.querySelector('.time strong')?.textContent?.trim()).toBe('Tiempo:');
      // The delivery date stays last.
      expect(facts).toEqual(['Nº de intento: 2', 'Fecha de entrega: <2026-10-27T09:58:00Z>']);
    });

    it('puts the verdict badge on the same line as "Resultado"', () => {
      const head = render(GRADED, PASSED).querySelector('.head');

      expect(head?.querySelector('h2')?.textContent?.trim()).toBe('Resultado');
      expect(head?.querySelector('generic-badge')?.textContent).toContain('Aprobado');
    });

    it('shows the grade over the top of its scale, as a grade and not as points', () => {
      const grade = render(GRADED, PASSED).querySelector('.grade');

      expect(grade?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Nota del intento: 75,00 / 100');
      expect(grade?.textContent).not.toContain('pts');
    });

    it('titles only the card: the attempt area has none and the rewards add one heading for the items', () => {
      const host = render(GRADED, PASSED);
      const headings = [...host.querySelectorAll('h1, h2, h3, h4, h5, h6')];

      // "Resultado" (h2), then the items of the rewards (h3): no level is skipped.
      expect(headings[0]?.tagName).toBe('H2');
      expect(headings.slice(1).every(heading => heading.tagName === 'H3')).toBe(true);
      expect(headings.slice(1).every(heading => heading.closest('app-attempt-reward'))).toBe(true);
      expect(
        host.querySelector('.column.attempt h2, .column.attempt h3, .column.attempt h4'),
      ).toBeNull();
      expect(text(host)).not.toContain('Tu intento');
    });

    it('tolerates a null attempt number (recovery and LLM attempts)', () => {
      const host = render(GRADED, { ...PASSED, facts: facts({ attemptNumber: null }) });

      expect(text(host)).not.toContain('Nº de intento');
      expect(text(host)).toContain('Tiempo');
    });

    it('puts the time the attempt allowed after the time it took, both from Motor', () => {
      const host = render(GRADED, { ...PASSED, facts: facts({ limitSeconds: 1200 }) });

      expect(host.querySelector('.time')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
        'Tiempo: 12 min 34 s de 20 min',
      );
    });

    it('shows only the time it took when the attempt had no time limit', () => {
      const host = render(GRADED, { ...PASSED, facts: facts({ limitSeconds: null }) });

      expect(host.querySelector('.time')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
        'Tiempo: 12 min 34 s',
      );
    });

    it('shows no time limit on its own when Motor did not say how long it took', () => {
      const host = render(GRADED, {
        ...PASSED,
        facts: facts({ durationSeconds: null, limitSeconds: 1200 }),
      });

      expect(host.querySelector('.time')).toBeNull();
      expect(text(host)).not.toContain('20 min');
    });

    it('keeps the grade and the delivery time of the result when the settlement timed out', () => {
      const host = render(GRADED, { kind: 'timeout' });

      expect(text(host)).toContain('Nota del intento: 75,00 / 100');
      expect(text(host)).toContain('<2026-10-27T09:58:00Z>');
      expect(host.querySelector('.head generic-badge')).toBeNull();
    });

    it("dates the delivery with the result's time, which carries its zone, over Motor's", () => {
      // Motor's zoneless time would read as the browser's local time: three hours off in UTC.
      const host = render(
        { ...GRADED, submittedAt: '2026-10-27T12:58:00Z' },
        { ...PASSED, facts: facts({ submittedAt: '2026-10-27T09:58:00' }) },
      );

      expect(text(host)).toContain('Fecha de entrega: <2026-10-27T12:58:00Z>');
    });

    it("falls back to Motor's delivery time, read as Buenos Aires time", () => {
      const host = render(
        { ...GRADED, submittedAt: null },
        { ...PASSED, facts: facts({ submittedAt: '2026-10-27T09:58:00' }) },
      );

      expect(text(host)).toContain('Fecha de entrega: <2026-10-27T09:58:00-03:00>');
    });

    it('keeps the verdict when Accounting timed out after Motor answered', () => {
      const host = render(GRADED, { kind: 'timeout', facts: facts(), verdict: 'passed' });

      expect(host.querySelector('.head generic-badge')?.textContent).toContain('Aprobado');
    });

    it('names the grade as adjusted by the professor when the result says so', () => {
      expect(text(render({ ...GRADED, manuallyAdjusted: true }))).toContain(
        'Nota ajustada por el profesor',
      );
      expect(text(render(GRADED))).not.toContain('Nota ajustada por el profesor');
    });
  });

  describe('the rewards and items areas', () => {
    it('shows no rewards area when there is no settlement step (a test attempt)', () => {
      const host = render(GRADED, null);

      expect(host.querySelector('app-attempt-reward')).toBeNull();
      expect(text(host)).toContain('Nota del intento');
    });

    it('shows the processing state next to the grade while the rewards are calculated', () => {
      const host = render(GRADED, { kind: 'settling' });

      expect(text(host)).toContain(i18n.t('attemptResult.reward.settling'));
      expect(host.querySelector('app-attempt-reward section')?.getAttribute('aria-busy')).toBe(
        'true',
      );
    });

    it('lists the consumed items it is given, in the rewards area', () => {
      const host = render(GRADED, PASSED, {
        consumed: [
          {
            id: 'i-1',
            effect: 'BOOST_XP',
            name: 'Elixir de XP',
            art: { kind: 'xp-boost', tier: 1 },
            remainingUses: 0,
            maxCharges: 1,
          },
        ],
        pending: false,
      });

      expect(host.querySelector('app-attempt-reward .item-name')?.textContent?.trim()).toBe(
        'Elixir de XP',
      );
    });

    it('does not list the questions: that detail is in "Ver mis respuestas"', () => {
      const host = render(GRADED, PASSED);

      expect(host.querySelector('ol')).toBeNull();
      expect(text(host)).not.toContain(i18n.t('theoretical.attempt.result.viewSummary'));
    });
  });

  describe('grade scale of 10 (HU71)', () => {
    it('shows the grade divided by 10', () => {
      expect(text(render({ ...GRADED, gradeScale: 10 }))).toContain('Nota del intento: 7,50 / 10');
    });

    it('rounds 87,55 up to 8,76', () => {
      expect(text(render({ ...GRADED, grade: 87.55, gradeScale: 10 }))).toContain(
        'Nota del intento: 8,76 / 10',
      );
    });

    it('stays on 100 when the result carries no scale', () => {
      expect(text(render({ ...GRADED, gradeScale: undefined }))).toContain(
        'Nota del intento: 75,00 / 100',
      );
    });
  });

  describe('without a grade', () => {
    it('draws no card while a professor corrects it, and keeps "Ver mis respuestas"', () => {
      const host = render(
        result('UNDER_REVIEW', {
          correction: 'DEFERRED',
          items: [{ itemVersionId: 10, pointsObtained: null, pointsPossible: 25 }],
        }),
        { kind: 'pending-manual' },
      );

      expect(host.querySelector('generic-card')).toBeNull();
      expect(text(host)).not.toContain('Nota del intento');
      expect(text(host)).toContain(i18n.t('theoretical.attempt.result.viewAnswers'));
    });
  });

  describe('actions', () => {
    it('asks for "Ver mis respuestas" under the card', () => {
      const host = render(GRADED, PASSED);
      let asked = 0;
      fixture.componentInstance.viewAnswers.subscribe(() => asked++);

      host.querySelector<HTMLElement>('.actions generic-button button')?.click();

      expect(asked).toBe(1);
      expect(host.querySelector('generic-card .actions')).toBeNull();
    });

    it('takes the actions to the bottom edge when the page leaves the summary more room', () => {
      render(GRADED, PASSED);

      const styles = Array.from(document.querySelectorAll('style'))
        .map(style => style.textContent ?? '')
        .join('');
      expect(styles).toMatch(/\.actions[^{,]*\{[^}]*margin-block-start:\s*auto/);
    });

    it('has no other way back: the page header owns it', () => {
      const host = render(GRADED, PASSED);

      expect(host.querySelectorAll('.actions generic-button')).toHaveLength(1);
      expect(text(host)).not.toContain('Volver');
    });

    it('offers no "Ver mis respuestas" when the attempt has no questions to show', () => {
      const host = render({ ...GRADED, items: [] }, PASSED);

      expect(text(host)).not.toContain(i18n.t('theoretical.attempt.result.viewAnswers'));
    });

    it('offers "Ver mis respuestas" for a graded attempt whose correction is withheld', () => {
      fixture = TestBed.createComponent(AttemptSummaryComponent);
      fixture.componentRef.setInput('result', { ...GRADED, items: [] });
      fixture.componentRef.setInput('reward', PASSED);
      fixture.componentRef.setInput('questionCount', 2);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;

      expect(text(host)).toContain(i18n.t('theoretical.attempt.result.viewAnswers'));
      expect(text(host)).not.toContain('correctas');
    });

    it('offers no "Ver mis respuestas" on a challenge that shows the grade alone', () => {
      fixture = TestBed.createComponent(AttemptSummaryComponent);
      fixture.componentRef.setInput('result', { ...GRADED, items: [] });
      fixture.componentRef.setInput('reward', PASSED);
      fixture.componentRef.setInput('questionCount', 2);
      fixture.componentRef.setInput('answersVisible', false);
      fixture.detectChanges();

      expect(text(fixture.nativeElement as HTMLElement)).not.toContain(
        i18n.t('theoretical.attempt.result.viewAnswers'),
      );
    });

    it('projects what the page adds next to the actions', () => {
      @Component({
        imports: [AttemptSummaryComponent],
        template: `
          <app-attempt-summary [result]="result()">
            <span class="extra">x</span>
          </app-attempt-summary>
        `,
      })
      class HostComponent {
        readonly result = signal(GRADED);
      }

      const host = TestBed.createComponent(HostComponent);
      host.detectChanges();

      expect((host.nativeElement as HTMLElement).querySelector('.actions .extra')).not.toBeNull();
    });
  });
});
