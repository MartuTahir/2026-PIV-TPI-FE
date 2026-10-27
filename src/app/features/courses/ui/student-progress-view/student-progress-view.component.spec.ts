import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { Zone } from '../../../ranking/data-access/ranking.models';
import { CourseGradeStatus } from '../../data-access/cohort-grades.models';
import { StudentProgressView } from '../../data-access/student-progress.view';
import { StudentProgressViewComponent } from './student-progress-view.component';

const readyStates: StudentProgressView['states'] = {
  roadmap: 'ready',
  level: 'ready',
  account: 'ready',
  grade: 'ready',
  attendance: 'ready',
  ranking: 'ready',
};

function buildView(overrides: Partial<StudentProgressView> = {}): StudentProgressView {
  return {
    states: readyStates,
    roadmap: {
      xpTotal: 120,
      currentStreak: 3,
      maxStreak: 7,
      totalNodes: 4,
      completedNodes: 2,
      lockedNodes: 1,
      completionPercent: 50,
    },
    level: {
      level: 2,
      totalXp: 120,
      currentXp: 50,
      levelXp: 100,
      xpToNextLevel: 50,
      maxLevel: false,
      percent: 50,
    },
    account: { coins: 30, lives: 2, maxLives: 3 },
    grade: {
      finalScore: 75,
      status: 'APPROVED',
      approvalThreshold: 60,
      passed: 1,
      failed: 1,
      pending: 1,
      pendingCorrection: 1,
      challenges: [
        {
          challengeId: 'c1',
          title: 'Loops',
          mandatory: true,
          countedScore: 80,
          verdict: 'PASSED',
          status: 'COMPLETED',
          attemptsUsed: 1,
          attemptsLeft: 2,
          pendingCorrection: false,
        },
        {
          challengeId: 'c2',
          title: null,
          mandatory: false,
          countedScore: null,
          verdict: 'FAILED',
          status: 'FAILED',
          attemptsUsed: 1,
          attemptsLeft: 0,
          pendingCorrection: true,
        },
        {
          challengeId: 'c3',
          title: 'Recursion',
          mandatory: true,
          countedScore: 40,
          verdict: 'PENDING',
          status: 'IN_PROGRESS',
          attemptsUsed: 1,
          attemptsLeft: 1,
          pendingCorrection: false,
        },
        {
          challengeId: 'c4',
          title: 'Final',
          mandatory: true,
          countedScore: null,
          verdict: null,
          status: 'NOT_STARTED',
          attemptsUsed: 0,
          attemptsLeft: 3,
          pendingCorrection: false,
        },
      ],
    },
    attendance: {
      percent: 80,
      classesGiven: 10,
      absences: 2,
      flagged: true,
      observation: 'Llega puntual.',
    },
    ranking: {
      position: 2,
      percentile: 90,
      zone: 'p90',
      totalEnrolled: 20,
      xpTotal: 120,
      nodeLevel: 2,
    },
    ...overrides,
  };
}

describe('StudentProgressViewComponent', () => {
  let fixture: ComponentFixture<StudentProgressViewComponent>;

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function card(index: number): HTMLElement {
    return (fixture.nativeElement as HTMLElement).querySelectorAll('generic-disclosure')[
      index
    ] as HTMLElement;
  }

  function create(view: StudentProgressView): void {
    fixture = TestBed.createComponent(StudentProgressViewComponent);
    fixture.componentRef.setInput('view', view);
    fixture.componentRef.setInput('courseName', 'Programacion IV');
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentProgressViewComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    }).compileComponents();
  });

  it('render_whenEverySectionIsReady_showsTheDataAndLinks', () => {
    create(buildView());

    expect(text()).toContain('Programacion IV');
    expect(text()).toContain('120');
    expect(text()).toContain('Mejor racha: 7 días');
    expect(text()).toContain('1 nodos bloqueados');
    expect(text()).toContain('Faltan 50 XP para el siguiente nivel.');
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('.level-xp [role="progressbar"]')
        ?.getAttribute('aria-label'),
    ).toBe('50 de 100 XP para completar el nivel.');
    // The challenges are behind two buttons now, so the card keeps its size.
    expect(text()).toContain('Corregidos (2)');
    expect(text()).toContain('Sin corregir (2)');
    expect(text()).not.toContain('Loops');
    expect(text()).toContain('Llega puntual.');
    expect(text()).toContain('Top 10%');

    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a')).map(
      link => link.getAttribute('href'),
    );
    expect(links).toEqual([
      '/courses/cohort-1/general',
      '/courses/cohort-1/my-attempts',
      '/courses/cohort-1/my-attendance',
      '/courses/cohort-1/my-attendance/ranking',
    ]);
  });

  it('render_whenSectionsAreLoading_showsSkeletons', () => {
    create(
      buildView({
        states: {
          roadmap: 'loading',
          level: 'loading',
          account: 'loading',
          grade: 'loading',
          attendance: 'loading',
          ranking: 'loading',
        },
      }),
    );
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-skeleton'),
    ).toHaveLength(6);
  });

  it('render_whenSectionsFail_showsErrorsAndEmitsRetry', () => {
    create(
      buildView({
        states: {
          roadmap: 'error',
          level: 'error',
          account: 'error',
          grade: 'error',
          attendance: 'error',
          ranking: 'error',
        },
      }),
    );
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll(
      'generic-button button',
    );
    expect(buttons).toHaveLength(6);
    (buttons[0] as HTMLButtonElement).click();
    expect(retry).toHaveBeenCalledOnce();
  });

  it('render_whenSectionsAreEmpty_showsEmptyStates', () => {
    create(
      buildView({
        states: {
          roadmap: 'empty',
          level: 'empty',
          account: 'empty',
          grade: 'empty',
          attendance: 'empty',
          ranking: 'empty',
        },
      }),
    );
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-empty-state'),
    ).toHaveLength(6);
  });

  it('render_whenLevelIsMax_showsTheMaxBadge', () => {
    create(
      buildView({
        level: {
          level: 10,
          totalXp: 500,
          currentXp: 0,
          levelXp: 0,
          xpToNextLevel: null,
          maxLevel: true,
          percent: 100,
        },
      }),
    );
    expect(text()).toContain('Nivel máximo');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.level-xp generic-progress'),
    ).toBeNull();
  });

  it('render_whenLevelHasNoNextLevel_showsNoHint', () => {
    create(
      buildView({
        level: {
          level: 2,
          totalXp: 120,
          currentXp: 50,
          levelXp: 100,
          xpToNextLevel: null,
          maxLevel: false,
          percent: 50,
        },
      }),
    );
    expect(text()).not.toContain('Faltan');
  });

  it('render_whenRoadmapHasNoCompletion_showsNoProgressBar', () => {
    create(
      buildView({
        roadmap: {
          xpTotal: 0,
          currentStreak: 0,
          maxStreak: 0,
          totalNodes: 0,
          completedNodes: 0,
          lockedNodes: 0,
          completionPercent: null,
        },
      }),
    );
    expect(card(0).querySelector('generic-progress')).toBeNull();
    expect(text()).not.toContain('bloqueados');
  });

  it('render_whenGradeHasNoChallenges_showsTheEmptyState', () => {
    create(
      buildView({
        grade: {
          finalScore: null,
          status: 'NOT_STARTED',
          approvalThreshold: 60,
          passed: 0,
          failed: 0,
          pending: 0,
          pendingCorrection: 0,
          challenges: [],
        },
      }),
    );
    expect(text()).toContain('Todavía no hay desafíos calificados.');
    expect(card(3).querySelector('generic-grade-badge')).toBeNull();
  });

  it('render_whenAttendanceHasNoPercent_showsNoProgressBar', () => {
    create(
      buildView({
        attendance: {
          percent: null,
          classesGiven: 0,
          absences: 0,
          flagged: false,
          observation: null,
        },
      }),
    );
    expect(card(4).querySelector('generic-progress')).toBeNull();
  });

  it('render_whenSectionsAreClosed_showsOneLineOfNumbersUnderEachTitle', () => {
    create(buildView());
    const sections = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-disclosure'),
    ).map(section => (section.textContent ?? '').replace(/\s+/g, ' '));

    expect(sections[0]).toContain('XP: 120 · Nodos: 2 / 4');
    expect(sections[1]).toContain('Nivel 2 · XP: 50 / 100');
    expect(sections[2]).toContain('Monedas: 30 · Vidas: 2 / 3');
    expect(sections[3]).toContain('Nota: 75 · Aprobados: 1 · Desaprobados: 1');
    expect(sections[4]).toContain('Asistencia: 80% · Faltas: 2');
    expect(sections[5]).toContain('Posición: 2 / 20 · Percentil: 90');
  });

  it('render_whenSectionsAreClosedWhileLoadingOrFailing_saysSoUnderTheirTitles', () => {
    create(buildView({ states: { ...readyStates, roadmap: 'loading', account: 'error' } }));

    expect(card(0).textContent).toContain('Cargando…');
    expect(card(2).textContent).toContain('No pudimos cargar esta sección');
  });

  it('render_whenTheTitleIsPressed_opensAndClosesTheSection', () => {
    create(buildView());
    const root = fixture.nativeElement as HTMLElement;
    const toggle = card(2).querySelector<HTMLButtonElement>('button.toggle');
    const body = card(2).querySelector<HTMLElement>('.body');

    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(body?.hidden).toBe(true);

    toggle?.click();
    fixture.detectChanges();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(
      root.querySelector('#' + toggle?.getAttribute('aria-controls'))?.hasAttribute('hidden'),
    ).toBe(false);

    toggle?.click();
    fixture.detectChanges();
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
  });

  it('render_whenASectionHasNoData_showsNoSummaryForIt', () => {
    create(buildView({ states: { ...readyStates, account: 'error' }, account: null }));
    const account = card(2);

    expect(account.textContent).not.toContain('Monedas:');
    expect(card(0).textContent).toContain('XP: 120');
  });

  it('gradeStatusKey_whenStatusChanges_returnsTheMatchingKey', () => {
    create(buildView());
    const component = fixture.componentInstance as unknown as {
      gradeStatusKey(status: CourseGradeStatus): string;
    };
    expect(component.gradeStatusKey('APPROVED')).toBe(
      'dashboard.studentProgress.grade.statusApproved',
    );
    expect(component.gradeStatusKey('FAILED')).toBe('dashboard.studentProgress.grade.statusFailed');
    expect(component.gradeStatusKey('IN_PROGRESS')).toBe(
      'dashboard.studentProgress.grade.statusInProgress',
    );
    expect(component.gradeStatusKey('NOT_STARTED')).toBe(
      'dashboard.studentProgress.grade.statusNotStarted',
    );
  });

  it('zoneKey_whenZoneChanges_returnsTheMatchingKey', () => {
    create(buildView());
    const component = fixture.componentInstance as unknown as {
      zoneKey(zone: Zone): string;
    };
    expect(component.zoneKey('p90')).toBe('dashboard.studentProgress.ranking.zoneP90');
    expect(component.zoneKey('p10')).toBe('dashboard.studentProgress.ranking.zoneP10');
    expect(component.zoneKey('none')).toBe('dashboard.studentProgress.ranking.zoneNone');
  });
});
