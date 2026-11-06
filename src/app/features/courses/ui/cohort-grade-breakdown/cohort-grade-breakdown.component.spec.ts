import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
// @vitest-environment jsdom
import '@angular/compiler';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { SystemSettingsService } from '../../../../core/config/system-settings';
import {
  SystemSettingsStub,
  provideSystemSettingsTesting,
} from '../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  CourseGradeBreakdown,
  GradeAttemptStatus,
  GradebookColumn,
} from '../../data-access/cohort-grades.models';
import { CohortGradeBreakdownComponent } from './cohort-grade-breakdown.component';
import { isDisclosureOpen } from '../../../../testing/disclosure.testing';

const column = (challengeId: string): GradebookColumn => ({
  challengeId,
  title: challengeId,
  sectionId: 's1',
  sectionName: 'Unit 1',
  mandatory: true,
  approvalThreshold: 60,
});

const breakdown: CourseGradeBreakdown = {
  studentId: 'u1',
  finalScore: 75.5,
  status: 'APPROVED',
  rule: 'AVERAGE_MANDATORY',
  approvalThreshold: 60,
  calculatedAt: null,
  challenges: [
    {
      challengeId: 'c2',
      title: 'Extra quiz',
      contentType: 'THEORETICAL',
      mandatory: null,
      weight: 1,
      approvalThreshold: null,
      bestScore: null,
      countedScore: null,
      countedAttemptId: null,
      verdict: null,
      status: 'NOT_STARTED',
      attemptsUsed: 0,
      attemptsLeft: 1,
      pendingCorrection: false,
      attempts: [],
    },
    {
      challengeId: 'c1',
      title: 'Loops TP',
      contentType: 'PRACTICAL',
      mandatory: true,
      weight: 1,
      approvalThreshold: 60,
      bestScore: 75.5,
      countedScore: 75.5,
      countedAttemptId: 'a2',
      verdict: 'PASSED',
      status: 'COMPLETED',
      attemptsUsed: 2,
      attemptsLeft: 0,
      pendingCorrection: false,
      xp: 100,
      coins: 50,
      attempts: [
        {
          attemptId: 'a1',
          attemptNumber: 1,
          category: 'NORMAL',
          status: 'COMPLETED',
          score: 40,
          verdict: 'FAILED',
          late: false,
          closureReason: null,
          startedAt: null,
          submittedAt: null,
          completedAt: null,
          evaluatedAt: null,
          durationMinutes: 20,
          resolutionDurationSeconds: 1200,
        },
        {
          attemptId: 'a2',
          attemptNumber: 2,
          category: 'NORMAL',
          status: 'COMPLETED',
          score: 75.5,
          verdict: 'PASSED',
          late: true,
          closureReason: null,
          startedAt: null,
          submittedAt: '2026-06-15T14:30:00.000Z',
          completedAt: null,
          evaluatedAt: null,
          durationMinutes: 45,
          resolutionDurationSeconds: 2700,
        },
        {
          attemptId: 'a3',
          attemptNumber: null,
          category: 'RECOVERY',
          status: 'FAILED',
          score: null,
          verdict: null,
          late: false,
          closureReason: 'EXPIRED',
          startedAt: null,
          submittedAt: null,
          completedAt: null,
          evaluatedAt: null,
          durationMinutes: null,
          resolutionDurationSeconds: null,
        },
      ],
    },
  ],
};

describe('CohortGradeBreakdownComponent', () => {
  let fixture: ComponentFixture<CohortGradeBreakdownComponent>;
  const scrollIntoView = vi.fn();
  let originalScrollIntoView: PropertyDescriptor | undefined;

  beforeEach(async () => {
    scrollIntoView.mockClear();
    // jsdom has no scrolling; the component asks the browser to bring the card into view.
    originalScrollIntoView = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'scrollIntoView',
    );
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: scrollIntoView,
    });
    await TestBed.configureTestingModule({
      imports: [CohortGradeBreakdownComponent],
      providers: [provideSpanishI18n(), provideSystemSettingsTesting(), provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortGradeBreakdownComponent);
  });

  afterEach(() => {
    if (originalScrollIntoView) {
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScrollIntoView);
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
    }
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (element: Element | null | undefined): string =>
    (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const challengeCards = (): HTMLElement[] =>
    Array.from(host().querySelectorAll<HTMLElement>('.challenge'));
  const card = (title: string): HTMLElement | undefined =>
    challengeCards().find(element => text(element.querySelector('.challenge-title')) === title);
  const attemptRows = (): HTMLElement[] =>
    Array.from(host().querySelectorAll<HTMLElement>('.attempt'));
  const facts = (attempt: HTMLElement): Record<string, string> =>
    Object.fromEntries(
      Array.from(attempt.querySelectorAll('.attempt-fact')).map(fact => [
        text(fact.querySelector('dt')),
        text(fact.querySelector('dd')),
      ]),
    );
  const setReady = (): void => {
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('breakdown', breakdown);
    fixture.componentRef.setInput('columns', [column('c1'), column('c2')]);
    fixture.detectChanges();
  };

  it('shows the first passed student attempt even when a newer attempt counts', () => {
    const history = structuredClone(breakdown);
    history.challenges[1].countedAttemptId = 'a2';
    history.challenges[1].attempts = history.challenges[1].attempts.slice(0, 2);
    history.challenges[1].attempts[0].verdict = 'PASSED';
    fixture.componentRef.setInput('studentView', true);
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('breakdown', history);
    fixture.detectChanges();

    const titles = attemptRows().map(row => text(row.querySelector('.attempt-title')));
    expect(titles[0]).toContain('Intento 1');
  });

  it('shows the newest attempt when none has passed', () => {
    const history = structuredClone(breakdown);
    history.challenges[1].attempts = history.challenges[1].attempts.slice(0, 2);
    history.challenges[1].attempts[1].verdict = 'FAILED';
    fixture.componentRef.setInput('studentView', true);
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('breakdown', history);
    fixture.detectChanges();

    expect(text(attemptRows()[0].querySelector('.attempt-title'))).toContain('Intento 2');
  });

  it('shows the outcome, the policy and one card per challenge in gradebook order', () => {
    setReady();

    expect(text(host().querySelector('.final'))).toBe('75,5');
    expect(text(host().querySelector('.outcome'))).toContain('Aprobado');
    expect(text(host().querySelector('.policy'))).toContain(
      'promedio de los desafíos obligatorios',
    );
    expect(
      challengeCards().map(element => text(element.querySelector('.challenge-title'))),
    ).toEqual(['Loops TP', 'Extra quiz']);
  });

  it('hides the course summary but keeps the challenges when the page already shows it', () => {
    setReady();
    fixture.componentRef.setInput('showSummary', false);
    fixture.detectChanges();

    expect(host().querySelector('.summary-banner')).toBeNull();
    expect(host().querySelector('.policy')).toBeNull();
    expect(challengeCards()).toHaveLength(2);
  });

  it('shows the course summary by default', () => {
    setReady();

    expect(host().querySelector('.summary-banner')).not.toBeNull();
  });

  it('offers cancelling only for open attempts and emits the chosen one', () => {
    const withOpen = structuredClone(breakdown);
    withOpen.challenges[1].attempts[0] = {
      ...withOpen.challenges[1].attempts[0],
      attemptId: 'a-open',
      status: 'STARTED',
      score: null,
      verdict: null,
      closureReason: null,
    };
    withOpen.challenges[1].countedAttemptId = 'a-open';
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('breakdown', withOpen);
    fixture.componentRef.setInput('columns', [column('c1'), column('c2')]);
    fixture.componentRef.setInput('canAnnulAttempts', true);
    fixture.detectChanges();

    const cancel = Array.from(
      host().querySelectorAll<HTMLButtonElement>('generic-button button'),
    ).find(button => text(button).includes('Cancelar intento'));
    const targets: unknown[] = [];
    fixture.componentInstance.annulAttempt.subscribe(target => targets.push(target));
    cancel?.click();

    expect(targets).toEqual([
      {
        challengeId: 'c1',
        challengeTitle: 'Loops TP',
        attemptId: 'a-open',
        attemptTitle: 'Intento 1',
      },
    ]);
  });

  it('never offers cancellation on a closed attempt', () => {
    setReady();
    fixture.componentRef.setInput('canAnnulAttempts', true);
    fixture.detectChanges();

    expect(
      Array.from(host().querySelectorAll<HTMLButtonElement>('generic-button button')).some(button =>
        text(button).includes('Cancelar intento'),
      ),
    ).toBe(false);
  });

  it('shows the counted attempt in plain sight and folds the history into one disclosure', () => {
    setReady();
    const loops = card('Loops TP');
    expect(loops).toBeDefined();

    const primary = loops?.querySelector<HTMLElement>(':scope > .attempt');
    expect(primary?.classList.contains('counted')).toBe(true);
    expect(text(primary?.querySelector('.attempt-title') ?? null)).toContain('Intento 2');
    expect(text(primary)).toContain('Cuenta para la nota');
    expect(text(primary)).toContain('Entregado tarde');
    expect(text(primary?.querySelector('.attempt-score-value') ?? null)).toBe('75,5 / 100');
    expect(primary?.querySelector('.attempt-score')?.classList.contains('passed')).toBe(true);

    expect(isDisclosureOpen(loops?.querySelector('generic-disclosure'))).toBe(false);
    expect(text(loops?.querySelector('generic-disclosure') ?? null)).toContain(
      'Otros intentos (2)',
    );

    const history = Array.from(
      loops?.querySelectorAll<HTMLElement>('generic-disclosure .attempt') ?? [],
    );
    expect(history).toHaveLength(2);
    expect(text(history[0].querySelector('.attempt-title'))).toContain('Intento 1');
    expect(history[0].classList.contains('counted')).toBe(false);
    expect(text(history[0])).not.toContain('Cuenta para la nota');
    expect(text(history[0].querySelector('.attempt-score-value'))).toBe('40 / 100');
    expect(history[0].querySelector('.attempt-score')?.classList.contains('failed')).toBe(true);
    expect(facts(primary!)).toMatchObject({
      Duración: '45 min',
    });
    expect(facts(history[0])).toMatchObject({
      Categoría: 'Normal',
      Estado: 'Corregido',
      Resultado: 'Desaprobado',
      Duración: '20 min',
    });
    expect(text(loops?.querySelector('.challenge-attempts'))).toBe(
      '2 de 2 intentos · 1 intento extra',
    );
    expect(text(loops?.querySelector('.challenge-flags'))).toContain('+100 XP');
    expect(text(loops?.querySelector('.challenge-flags'))).toContain('+50 monedas');
    expect(text(history[0].querySelector('.attempt-facts'))).not.toContain('·');

    expect(text(history[1].querySelector('.attempt-title'))).toContain('Intento extra');
    expect(facts(history[1])).toMatchObject({ Categoría: 'Recuperación' });
    expect(facts(history[1])).toMatchObject({ Estado: 'Vencido' });
    expect(history[1].querySelector('.attempt-score')).toBeNull();
  });

  it('shows the submission date only when the attempt has one, in the platform zone and format', () => {
    setReady();

    const attempts = attemptRows();
    expect(attempts).toHaveLength(3);
    // 14:30 UTC in the default SYS-02 zone (UTC-3) with the default SYS-03 pattern.
    expect(facts(attempts[0])['Entrega']).toBe('15/06/2026 11:30');
    expect(facts(attempts[1])).not.toHaveProperty('Entrega');
  });

  // The submission is 2026-06-15T14:30Z; each row is what the admin configures (SYS-02/03/04).
  it.each([
    ['UTC', 'dd/MM/yyyy HH:mm', 'es-AR', '15/06/2026 14:30'],
    ['America/Argentina/Cordoba', 'dd/MM/yyyy HH:mm', 'es-AR', '15/06/2026 11:30'],
    ['America/Los_Angeles', 'dd/MM/yyyy HH:mm', 'es-AR', '15/06/2026 07:30'],
    ['Asia/Tokyo', 'dd/MM/yyyy HH:mm', 'es-AR', '15/06/2026 23:30'],
    ['Pacific/Kiritimati', 'dd/MM/yyyy HH:mm', 'es-AR', '16/06/2026 04:30'],
    ['America/Argentina/Cordoba', 'yyyy-MM-dd HH:mm', 'es-AR', '2026-06-15 11:30'],
    ['America/Argentina/Cordoba', 'MM/dd/yyyy hh:mm a', 'en-US', '06/15/2026 11:30 AM'],
    ['Asia/Tokyo', 'yyyy-MM-dd hh:mm a', 'en-US', '2026-06-15 11:30 PM'],
  ] as const)(
    're-formats the submission date for zone %s, pattern %s and locale %s',
    (timeZone, dateTimeFormat, numberLocale, expected) => {
      setReady();
      const settings = TestBed.inject(SystemSettingsService) as unknown as SystemSettingsStub;

      settings.settings.update(current => ({ ...current, timeZone, dateTimeFormat, numberLocale }));
      fixture.detectChanges();

      expect(facts(attemptRows()[0])['Entrega']).toBe(expected);
    },
  );

  it('states the challenge header once, outside the attempt it grades', () => {
    setReady();
    const loops = card('Loops TP');
    const primary = loops?.querySelector<HTMLElement>(':scope > .attempt');

    expect(text(loops?.querySelector('.challenge-score') ?? null)).toBe('75,5 / 100');
    expect(text(loops?.querySelector('.challenge-state') ?? null)).toBe('Aprobado');
    expect(text(loops?.querySelector('.challenge-meta') ?? null)).toBe('Práctico · Obligatorio');
    expect(text(loops?.querySelector('.challenge-note') ?? null)).toBe('Aprueba con más de 60');
    expect(primary?.querySelector('.challenge-meta')).toBeNull();
    expect(primary?.querySelector('.challenge-score')).toBeNull();
  });

  it('shows the score in the primary attempt even when it is the only attempt', () => {
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      challenges: [
        {
          ...breakdown.challenges[1],
          attempts: [breakdown.challenges[1].attempts[1]],
        },
      ],
    });
    fixture.componentRef.setInput('columns', [column('c1')]);
    fixture.detectChanges();

    const loops = card('Loops TP');
    expect(text(loops?.querySelector('.challenge-score') ?? null)).toBe('75,5 / 100');
    const primary = loops?.querySelector<HTMLElement>(':scope > .attempt');
    expect(primary?.querySelector('.attempt-score')).not.toBeNull();
    expect(text(primary?.querySelector('.attempt-score-value') ?? null)).toBe('75,5 / 100');
    expect(text(primary?.querySelector('.attempt-title') ?? null)).toContain('Intento 2');
    expect(text(primary)).toContain('Cuenta para la nota');
    expect(facts(primary!)).toMatchObject({ Resultado: 'Aprobado' });
  });

  it('marks the challenge requested by the route without hiding any other', () => {
    fixture.componentRef.setInput('expandedChallengeId', 'c1');
    setReady();

    const cards = challengeCards();
    expect(cards).toHaveLength(2);
    expect(cards[0].classList.contains('current')).toBe(true);
    expect(cards[1].classList.contains('current')).toBe(false);
    expect(text(cards[0].querySelector('.challenge-flags generic-badge'))).toBe(
      'Desafío consultado',
    );
    expect(cards[1].querySelector('.challenge-flags generic-badge')).toBeNull();
    expect(text(cards[1].querySelector('.challenge-score') ?? null)).toBe('');
    expect(host().querySelector('.challenges-toolbar')).toBeNull();
    expect(host().querySelectorAll('generic-disclosure')).toHaveLength(1);
  });

  it('brings the deep-linked challenge into view once its card exists', () => {
    fixture.componentRef.setInput('expandedChallengeId', 'c1');
    setReady();
    TestBed.flushEffects();
    // The effect schedules the scroll for the render that just drew the cards.
    fixture.detectChanges();

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(card('Loops TP'));
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'nearest' });
  });

  it('does not scroll when the route names no challenge', () => {
    setReady();
    fixture.detectChanges();

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('does not claim a challenge is mandatory when Motor does not know', () => {
    setReady();
    const extra = card('Extra quiz');

    expect(text(extra ?? null)).not.toContain('Obligatorio');
    expect(text(extra ?? null)).toContain('Todavía no hay intentos.');
    expect(extra?.querySelector('.challenge-note')).toBeNull();
    expect(extra?.querySelector('generic-disclosure')).toBeNull();
  });

  it('shows a loading list and a retry through the shared error state', () => {
    fixture.componentRef.setInput('state', 'loading');
    fixture.detectChanges();
    expect(host().querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(host().querySelectorAll('generic-skeleton').length).toBeGreaterThan(1);

    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    fixture.componentRef.setInput('state', 'error');
    fixture.detectChanges();
    expect(host().querySelector('app-error-state')).not.toBeNull();
    expect(text(host())).toContain('No pudimos cargar el desglose');
    host().querySelector<HTMLButtonElement>('app-error-state generic-button button')?.click();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('opens each practical delivery in the teacher review and offers no telemetry shortcut', () => {
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('breakdown', breakdown);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
    const context = '?cohortId=cohort-1&studentId=u1&challengeId=c1';
    const links = Array.from(host().querySelectorAll<HTMLAnchorElement>('.attempt a'));
    expect(links.map(link => link.getAttribute('href'))).toEqual(
      ['a2', 'a1', 'a3'].map(id => `/challenges/practical/attempts/${id}/review${context}`),
    );
    const delivery = links;
    expect(delivery.every(link => link.classList.contains('tpi-btn-primary'))).toBe(true);
    expect(delivery.map(link => text(link))).toEqual(['Ver entrega', 'Ver entrega', 'Ver entrega']);
    expect(text(host())).not.toContain('Ver telemetría');
    expect(links.every(link => !link.hasAttribute('target'))).toBe(true);
  });

  it('does not offer telemetry for theoretical or unknown challenge types', () => {
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      challenges: breakdown.challenges.map(challenge => ({
        ...challenge,
        contentType: challenge.challengeId === 'c1' ? 'THEORETICAL' : null,
      })),
    });
    fixture.detectChanges();
    expect(host().querySelectorAll('.attempt a')).toHaveLength(0);
  });

  /** A theoretical attempt that waits for the teacher, shown to the staff. */
  const renderPendingCorrection = (
    canCorrectTheory: boolean,
    status: GradeAttemptStatus = 'PENDING_MANUAL',
  ): void => {
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.componentRef.setInput('canCorrectTheory', canCorrectTheory);
    fixture.componentRef.setInput('breakdown', {
      ...breakdown,
      challenges: [
        {
          ...breakdown.challenges[0],
          contentType: 'THEORETICAL',
          pendingCorrection: true,
          attempts: [
            {
              attemptId: 'at-1',
              attemptNumber: 1,
              category: 'NORMAL',
              status,
              score: null,
              verdict: 'PENDING',
              late: false,
              closureReason: null,
              startedAt: null,
              submittedAt: null,
              completedAt: null,
              evaluatedAt: null,
              durationMinutes: null,
              resolutionDurationSeconds: null,
            },
          ],
        },
      ],
    });
    fixture.detectChanges();
  };

  it('does not offer the delivery nor the manual correction to a session its route would turn away', () => {
    renderPendingCorrection(false);

    expect(host().querySelector('.attempt a')).toBeNull();
  });

  it('does not offer the delivery of an attempt the student has not delivered', () => {
    renderPendingCorrection(true, 'STARTED');

    expect(host().querySelector('.attempt a')).toBeNull();
  });

  it('offers the delivery and the manual correction for theoretical attempts awaiting the teacher', () => {
    renderPendingCorrection(true);
    const [delivery, link] = Array.from(host().querySelectorAll<HTMLAnchorElement>('.attempt a'));
    // The student travels in the URL, so the view can list the student's other attempts.
    expect(delivery.getAttribute('href')).toBe(
      '/challenges/theoretical/teacher/attempts/at-1?cohortId=cohort-1&challengeId=c2&studentId=' +
        breakdown.studentId,
    );
    expect(text(delivery)).toBe('Ver entrega');
    // Grading starts from the tracking screen of the challenge, in this course.
    expect(link?.getAttribute('href')).toBe('/challenges/c2/tracking?cohortId=cohort-1');
    expect(text(link)).toBe('Corregir entrega');
    const extra = card('Extra quiz');
    expect(text(extra?.querySelector('.challenge-meta') ?? null)).toContain('Teórico');
    expect(text(extra?.querySelector('.attempt-facts') ?? null)).toContain('Pendiente');
  });

  it('offers existing student feedback only for corrected attempts, never teacher telemetry', () => {
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('breakdown', breakdown);
    fixture.componentRef.setInput('studentView', true);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
    const links = Array.from(host().querySelectorAll<HTMLAnchorElement>('.attempt a'));
    expect(links).toHaveLength(2);
    expect(links.every(link => link.classList.contains('tpi-btn-primary'))).toBe(true);
    expect(links[0].getAttribute('href')).toBe(
      '/attempts/a2/review?challengeId=c1&courseId=cohort-1',
    );
    expect(text(host())).not.toContain('Ver telemetría');
  });
});

// Register the locale used by the real regional formatter.
beforeEach(() => registerLocaleData(localeEsAr, 'es-AR'));
