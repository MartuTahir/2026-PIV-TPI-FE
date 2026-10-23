import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseGradeBreakdown, GradebookColumn } from '../../data-access/cohort-grades.models';
import { CohortGradeBreakdownComponent } from './cohort-grade-breakdown.component';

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
          durationMinutes: null,
          resolutionDurationSeconds: null,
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
          submittedAt: null,
          completedAt: null,
          evaluatedAt: null,
          durationMinutes: null,
          resolutionDurationSeconds: null,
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

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortGradeBreakdownComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortGradeBreakdownComponent);
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (element: Element | null): string =>
    (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

  it('shows the outcome, the policy and the challenges in gradebook order', () => {
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('breakdown', breakdown);
    fixture.componentRef.setInput('columns', [column('c1'), column('c2')]);
    fixture.detectChanges();

    expect(text(host().querySelector('.final'))).toBe('75,5');
    expect(text(host().querySelector('.outcome'))).toContain('Aprobado');
    expect(text(host().querySelector('.policy'))).toContain(
      'promedio de los desafíos obligatorios',
    );
    const groups = Array.from(host().querySelectorAll('generic-disclosure')).map(text);
    expect(groups[0]).toContain('Loops TP');
    expect(groups[1]).toContain('Extra quiz');
  });

  it('explains every attempt and names the one that counts', () => {
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('breakdown', breakdown);
    fixture.componentRef.setInput('columns', [column('c1'), column('c2')]);
    fixture.detectChanges();

    const attempts = Array.from(host().querySelectorAll('li.attempt')).map(text);
    expect(attempts).toHaveLength(3);
    expect(attempts[0]).toContain('Intento 1');
    expect(attempts[0]).toContain('Nota: 40');
    expect(attempts[0]).not.toContain('Cuenta para la nota');
    expect(attempts[1]).toContain('Cuenta para la nota');
    expect(attempts[1]).toContain('Entregado tarde');
    expect(attempts[2]).toContain('Intento extra');
    expect(attempts[2]).toContain('Recuperación');
    expect(attempts[2]).toContain('Vencido');
  });

  it('does not claim a challenge is mandatory when Motor does not know', () => {
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('breakdown', breakdown);
    fixture.detectChanges();

    const extra = Array.from(host().querySelectorAll('generic-disclosure')).find(group =>
      text(group).includes('Extra quiz'),
    );
    expect(text(extra ?? null)).not.toContain('Obligatorio');
    expect(text(extra ?? null)).toContain('Todavía no hay intentos.');
  });

  it('shows a busy placeholder while loading and a retry when it fails', () => {
    fixture.componentRef.setInput('state', 'loading');
    fixture.detectChanges();
    expect(host().querySelector('[aria-busy="true"]')).not.toBeNull();

    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    fixture.componentRef.setInput('state', 'error');
    fixture.detectChanges();
    expect(text(host())).toContain('No pudimos cargar el desglose');
    host().querySelector<HTMLButtonElement>('generic-button button')?.click();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('links each practical attempt to its own telemetry and keeps the course/student context', () => {
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('breakdown', breakdown);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
    const links = Array.from(host().querySelectorAll<HTMLAnchorElement>('li.attempt a'));
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/challenges/practical/attempts/a1/evidence?cohortId=cohort-1&studentId=u1&challengeId=c1',
      '/challenges/practical/attempts/a2/evidence?cohortId=cohort-1&studentId=u1&challengeId=c1',
      '/challenges/practical/attempts/a3/evidence?cohortId=cohort-1&studentId=u1&challengeId=c1',
    ]);
    expect(links.every(link => link.classList.contains('tpi-btn-primary'))).toBe(true);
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
    expect(host().querySelectorAll('li.attempt a')).toHaveLength(0);
  });

  it('offers existing student feedback only for corrected attempts, never teacher telemetry', () => {
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('breakdown', breakdown);
    fixture.componentRef.setInput('studentView', true);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
    const links = Array.from(host().querySelectorAll<HTMLAnchorElement>('li.attempt a'));
    expect(links).toHaveLength(2);
    expect(links.every(link => link.classList.contains('tpi-btn-primary'))).toBe(true);
    expect(links[0].getAttribute('href')).toBe(
      '/attempts/a1/review?challengeId=c1&courseId=cohort-1',
    );
    expect(text(host())).not.toContain('Ver telemetría');
  });
});
