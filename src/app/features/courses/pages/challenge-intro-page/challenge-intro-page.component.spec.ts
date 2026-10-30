import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { OpenAttemptCommand } from '../../../roadmap/data-access/challenge-attempt/challenge-attempt.models';
import { ChallengeAttemptService } from '../../../roadmap/data-access/challenge-attempt/challenge-attempt.service';
import { ChallengeIntro, ChallengeIntroService } from '../../data-access/challenge-intro.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  CourseGradeBreakdown,
  CourseGradeChallenge,
  GradeAttemptStatus,
} from '../../data-access/cohort-grades.models';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import { ChallengeIntroPageComponent } from './challenge-intro-page.component';

const INTRO: ChallengeIntro = {
  challengeId: 'challenge-1',
  title: 'Búsqueda binaria',
  description: '<p>Buscá un valor en un <strong>arreglo ordenado</strong>.</p>',
  type: 'PRACTICAL',
  difficulty: 'MEDIUM',
  retries: 3,
  timeLimitMinutes: 45,
  dueDate: null,
  approvalThreshold: 60,
  thresholdInclusive: false,
  xp: 120,
  coins: 15,
  itemsAllowed: true,
  llmAllowed: false,
};

const own = (
  changes: Partial<CourseGradeChallenge> = {},
  statuses: GradeAttemptStatus[] = [],
): CourseGradeChallenge => ({
  challengeId: 'challenge-1',
  title: 'Búsqueda binaria',
  contentType: 'PRACTICAL',
  mandatory: true,
  weight: null,
  approvalThreshold: null,
  bestScore: null,
  countedScore: null,
  countedAttemptId: null,
  verdict: null,
  status: 'IN_PROGRESS',
  attemptsUsed: statuses.length,
  attemptsLeft: null,
  pendingCorrection: false,
  attempts: statuses.map((status, index) => ({
    attemptId: `attempt-${index}`,
    attemptNumber: index + 1,
    category: 'NORMAL',
    status,
    score: null,
    verdict: null,
    late: false,
    closureReason: null,
    startedAt: null,
    submittedAt: null,
    completedAt: null,
    evaluatedAt: null,
    durationMinutes: null,
    resolutionDurationSeconds: null,
  })),
  ...changes,
});

describe('ChallengeIntroPageComponent', () => {
  let fixture: ComponentFixture<ChallengeIntroPageComponent>;
  const intro = signal<ChallengeIntro | undefined>(INTRO);
  const introError = signal<unknown>(undefined);
  const reload = vi.fn();
  const history = signal<CourseGradeBreakdown | undefined>(undefined);
  const opening = signal(false);
  const open = vi.fn<(command: OpenAttemptCommand) => void>();

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const page = (): ChallengeIntroPageComponent => fixture.componentInstance;
  const startButton = (): HTMLButtonElement => root().querySelector<HTMLButtonElement>('.start')!;
  const fact = (key: string): string =>
    root().querySelector(`[data-fact="${key}"] dd`)?.textContent?.trim() ?? '';

  const setHistory = (challenges: CourseGradeChallenge[]): void => {
    history.set({
      studentId: 'student',
      finalScore: null,
      status: 'IN_PROGRESS',
      rule: 'AVERAGE_ALL',
      approvalThreshold: 60,
      calculatedAt: null,
      challenges,
    });
    fixture.detectChanges();
  };

  const setIntro = (changes: Partial<ChallengeIntro>): void => {
    intro.set({ ...INTRO, ...changes });
    fixture.detectChanges();
  };

  beforeEach(async () => {
    intro.set(INTRO);
    introError.set(undefined);
    history.set(undefined);
    opening.set(false);
    open.mockClear();
    reload.mockClear();
    await TestBed.configureTestingModule({
      imports: [ChallengeIntroPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'course-1' }) } },
        {
          provide: ChallengeIntroService,
          useValue: {
            intro: () => ({
              hasValue: () => !introError() && intro() !== undefined,
              value: intro,
              error: introError,
              isLoading: signal(false),
              reload,
            }),
          },
        },
        {
          provide: CohortGradesService,
          useValue: {
            ownBreakdown: () => ({
              hasValue: () => history() !== undefined,
              value: history,
              error: signal(undefined),
              isLoading: signal(false),
              reload: vi.fn(),
            }),
          },
        },
        { provide: ChallengeAttemptService, useValue: { opening, open } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeIntroPageComponent);
    fixture.componentRef.setInput('challengeId', 'challenge-1');
    fixture.componentRef.setInput('nodeId', 'node-1');
    fixture.componentRef.setInput('nodeType', 'practical-challenge');
    fixture.componentRef.setInput('sectionId', 'unit-1');
    fixture.componentRef.setInput('livesPolicy', 'STANDARD');
    fixture.detectChanges();
  });

  describe('statement', () => {
    it('shows the challenge title as the page heading', () => {
      expect(root().querySelector('generic-title')?.textContent).toContain('Búsqueda binaria');
    });

    it('renders the HTML statement the professor wrote', () => {
      const statement = root().querySelector('app-challenge-description')!;
      expect(statement.querySelector('strong')?.textContent).toBe('arreglo ordenado');
    });

    it('never runs a script hidden in the statement', () => {
      setIntro({
        description: '<p>Hola</p><img src="x" onerror="alert(1)"><script>alert(2)</script>',
      });
      const statement = root().querySelector('app-challenge-description')!;
      expect(statement.innerHTML).not.toContain('onerror');
      expect(statement.innerHTML).not.toContain('<script');
      expect(statement.textContent).toContain('Hola');
    });

    it('turns a plain text statement into readable paragraphs', () => {
      setIntro({ description: 'Primera línea\n\nSegunda línea' });
      expect(root().querySelector('app-challenge-description')?.textContent).toContain(
        'Segunda línea',
      );
    });

    it('says so when the professor wrote no statement', () => {
      setIntro({ description: '   ' });
      expect(root().querySelector('app-challenge-description')).toBeNull();
      expect(root().textContent).toContain('no escribió una consigna');
    });

    it('labels the type and the difficulty', () => {
      const badges = root().querySelector('.badges')!.textContent;
      expect(badges).toContain('Práctico');
      expect(badges).toContain('Media');
    });

    it('labels a theoretical challenge as theoretical', () => {
      setIntro({ type: 'THEORETICAL' });
      expect(root().querySelector('.badges')!.textContent).toContain('Teórico');
    });

    it('never claims whether the challenge is mandatory: that belongs to the roadmap node', () => {
      const badges = root().querySelector('.badges')!.textContent;
      expect(badges).not.toContain('Obligatorio');
      expect(badges).not.toContain('Optativo');
      expect(root().querySelectorAll('.badges generic-badge')).toHaveLength(2);
    });

    it('offers a way back to the course', () => {
      expect(page().backLink()).toBe('/courses/course-1/general');
    });
  });

  describe('rules', () => {
    it('lists the attempts, time, threshold and rewards', () => {
      expect(fact('attempts')).toBe('0 de 3 usados');
      expect(fact('time')).toBe('45 min');
      expect(fact('threshold')).toBe('Más de 60');
      expect(fact('xp')).toBe('+120 XP');
      expect(fact('coins')).toBe('+15 monedas');
    });

    it('counts the attempts already used in this course', () => {
      setHistory([own({}, ['COMPLETED', 'FAILED'])]);
      expect(fact('attempts')).toBe('2 de 3 usados');
    });

    it('reads unlimited attempts and no time limit in words', () => {
      setIntro({ retries: null, timeLimitMinutes: null });
      expect(fact('attempts')).toBe('Sin límite');
      expect(fact('time')).toBe('Sin límite de tiempo');
    });

    it('says when the threshold itself passes', () => {
      setIntro({ thresholdInclusive: true });
      expect(fact('threshold')).toBe('60 o más');
    });

    it('leaves out the rules the challenge does not define', () => {
      setIntro({ approvalThreshold: null, xp: null, coins: null });
      expect(
        page()
          .facts()
          .map(item => item.key),
      ).toEqual(['attempts', 'time']);
    });

    it('shows the deadline when there is one', () => {
      setIntro({ dueDate: '2026-11-30T23:59:00' });
      expect(fact('due')).not.toBe('');
      expect(fact('due')).toContain('2026');
    });

    it('says which helpers the attempt allows', () => {
      expect(root().querySelector('[data-helper="items"]')).not.toBeNull();
      expect(root().querySelector('[data-helper="llm"]')).toBeNull();
      setIntro({ llmAllowed: true, itemsAllowed: false });
      expect(root().querySelector('[data-helper="llm"]')).not.toBeNull();
      expect(root().querySelector('[data-helper="items"]')).toBeNull();
    });
  });

  describe('start', () => {
    it('opens the attempt exactly as the roadmap node did', () => {
      startButton().click();

      expect(open).toHaveBeenCalledWith({
        courseId: 'course-1',
        nodeId: 'node-1',
        challengeId: 'challenge-1',
        nodeType: 'practical-challenge',
        sectionId: 'unit-1',
        livesPolicy: 'STANDARD',
      });
    });

    it('drops a lives policy it does not know', () => {
      fixture.componentRef.setInput('livesPolicy', 'HACKED');
      fixture.detectChanges();
      startButton().click();

      expect(open.mock.calls[0][0].livesPolicy).toBeUndefined();
    });

    it('says "Empezar desafío" for a new attempt', () => {
      expect(startButton().textContent).toContain('Empezar desafío');
    });

    it('offers to resume an attempt that is still running', () => {
      setHistory([own({}, ['STARTED'])]);
      expect(page().running()).toBe(true);
      expect(startButton().textContent).toContain('Continuar intento');
      expect(startButton().disabled).toBe(false);
    });

    it('blocks the start when every attempt is used', () => {
      setHistory([own({ attemptsLeft: 0 }, ['FAILED', 'FAILED', 'FAILED'])]);
      expect(page().exhausted()).toBe(true);
      expect(startButton().disabled).toBe(true);
      expect(root().textContent).toContain('Ya usaste todos los intentos');
      startButton().click();
      expect(open).not.toHaveBeenCalled();
    });

    it('counts used attempts when the Motor does not report the ones left', () => {
      setHistory([own({ attemptsLeft: null }, ['FAILED', 'FAILED', 'FAILED'])]);
      expect(page().exhausted()).toBe(true);
    });

    it('never blocks a challenge with unlimited attempts', () => {
      setIntro({ retries: null });
      setHistory([own({}, ['FAILED', 'FAILED', 'FAILED', 'FAILED'])]);
      expect(page().exhausted()).toBe(false);
    });

    it('lets a running attempt resume even with no attempts left', () => {
      setHistory([own({ attemptsLeft: 0 }, ['FAILED', 'FAILED', 'STARTED'])]);
      expect(page().exhausted()).toBe(false);
      expect(startButton().disabled).toBe(false);
    });

    it('cannot start without the node it was opened from', () => {
      fixture.componentRef.setInput('nodeId', undefined);
      fixture.detectChanges();
      expect(page().canStart()).toBe(false);
      expect(startButton().disabled).toBe(true);
      expect(root().textContent).toContain('Abrí el desafío desde el mapa');
    });

    it('cannot start with a node type it does not know', () => {
      fixture.componentRef.setInput('nodeType', 'reading');
      fixture.detectChanges();
      expect(page().canStart()).toBe(false);
    });

    it('disables the button while the attempt is opening', () => {
      opening.set(true);
      fixture.detectChanges();
      expect(startButton().disabled).toBe(true);
      expect(startButton().getAttribute('aria-busy')).toBe('true');
    });
  });

  describe('states', () => {
    it('shows a loading state while the challenge is read', () => {
      intro.set(undefined);
      fixture.detectChanges();
      expect(page().state()).toBe('loading');
      expect(root().querySelector('[aria-busy="true"]')).not.toBeNull();
      expect(root().querySelector('.start')).toBeNull();
    });

    it('offers a retry when the read fails', () => {
      introError.set({ status: 503 });
      fixture.detectChanges();
      expect(page().state()).toBe('error');
      expect(root().textContent).toContain('No pudimos cargar el desafío');
      root().querySelector<HTMLButtonElement>('app-error-state button')?.click();
      expect(reload).toHaveBeenCalled();
    });

    it('says the challenge is not available on a 404, without a useless retry', () => {
      introError.set({ status: 404 });
      fixture.detectChanges();
      expect(page().missing()).toBe(true);
      expect(root().textContent).toContain('Este desafío no está disponible');
      expect(root().querySelector('app-error-state button')).toBeNull();
    });
    it('titles the page with the generic name until the challenge is read', () => {
      intro.set(undefined);
      fixture.detectChanges();
      expect(root().querySelector('generic-title')?.textContent).toContain('Antes de empezar');
    });
  });
});
