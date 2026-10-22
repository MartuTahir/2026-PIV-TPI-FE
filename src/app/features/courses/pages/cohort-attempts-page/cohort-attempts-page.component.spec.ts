import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseGradeBreakdown, CourseGradeChallenge } from '../../data-access/cohort-grades.models';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import { CohortAttemptsPageComponent } from './cohort-attempts-page.component';

const challenge = (id: string, attempts = true): CourseGradeChallenge => ({
  challengeId: id,
  title: `Challenge ${id}`,
  contentType: 'PRACTICAL',
  mandatory: null,
  weight: null,
  approvalThreshold: null,
  bestScore: null,
  countedScore: null,
  countedAttemptId: null,
  verdict: null,
  status: 'IN_PROGRESS',
  attemptsUsed: attempts ? 1 : 0,
  attemptsLeft: null,
  pendingCorrection: false,
  attempts: attempts
    ? [
        {
          attemptId: `attempt-${id}`,
          attemptNumber: 1,
          category: 'NORMAL',
          status: 'STARTED',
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
        },
      ]
    : [],
});

describe('CohortAttemptsPageComponent', () => {
  let fixture: ComponentFixture<CohortAttemptsPageComponent>;
  const value = signal<CourseGradeBreakdown>({
    studentId: 'student',
    finalScore: null,
    status: 'IN_PROGRESS',
    rule: 'AVERAGE_ALL',
    approvalThreshold: 60,
    calculatedAt: null,
    challenges: [
      ...Array.from({ length: 10 }, (_, index) => challenge(String(index))),
      challenge('empty', false),
    ],
  });
  const loading = signal(false);
  const error = signal<unknown>(undefined);
  const reload = vi.fn();

  beforeEach(async () => {
    localStorage.removeItem('tpi.view.courses.myAttempts');
    loading.set(false);
    error.set(undefined);
    await TestBed.configureTestingModule({
      imports: [CohortAttemptsPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'course-1' }) } },
        {
          provide: CohortGradesService,
          useValue: {
            ownBreakdown: () => ({
              hasValue: () => !error(),
              value,
              isLoading: loading,
              error,
              reload,
            }),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortAttemptsPageComponent);
    fixture.detectChanges();
  });

  it('groups the course history by challenge, hides unattempted challenges and paginates', () => {
    const page = fixture.componentInstance;
    expect(page.cohortId()).toBe('course-1');
    expect(page.filtered()).toHaveLength(10);
    expect(page.pageData()?.challenges).toHaveLength(8);
    page.setPage(1);
    expect(page.pageData()?.challenges.map(item => item.challengeId)).toEqual(['8', '9']);
    page.search.set('Challenge 2');
    expect(page.page()).toBe(0);
    expect(page.filtered()).toHaveLength(1);
  });

  it('restores the challenge page when returning from feedback', () => {
    fixture.componentRef.setInput('challengeId', '9');
    fixture.detectChanges();
    expect(fixture.componentInstance.page()).toBe(1);
    expect(
      fixture.componentInstance.pageData()?.challenges.map(item => item.challengeId),
    ).toContain('9');
  });

  it('gives the kit pager a full-width host instead of a shrinking flex item', () => {
    const root = fixture.nativeElement as HTMLElement;
    const wrapper = root.querySelector<HTMLElement>('.pagination')!;
    const pager = wrapper.querySelector<HTMLElement>('generic-pagination')!;
    expect(getComputedStyle(wrapper).display).toBe('block');
    expect(getComputedStyle(pager).width).toBe('100%');
    expect(getComputedStyle(pager).display).toBe('block');
    const secondPage = pager.querySelector<HTMLButtonElement>('button[aria-label="Página 2"]');
    expect(secondPage).not.toBeNull();
    secondPage!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.page()).toBe(1);
  });

  it('uses six challenge groups in cards mode and resets the page after filtering', () => {
    const page = fixture.componentInstance;
    page.setMode('cards');
    expect(page.pageData()?.challenges).toHaveLength(6);
    page.setPage(1);
    page.search.set('no matching title');
    fixture.detectChanges();
    expect(page.page()).toBe(0);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'No hay intentos con estos filtros',
    );
  });

  it('distinguishes failed reads from empty history and exposes retry', () => {
    error.set(new Error('offline'));
    fixture.detectChanges();
    expect(fixture.componentInstance.state()).toBe('error');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No pudimos cargar');
  });
});
