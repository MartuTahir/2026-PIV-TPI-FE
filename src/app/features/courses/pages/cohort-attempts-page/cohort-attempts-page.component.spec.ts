import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
    expect(page.pageRows()).toHaveLength(8);
    page.setPage(1);
    expect(page.pageRows().map(item => item.challengeId)).toEqual(['8', '9']);
    page.search.set('Challenge 2');
    expect(page.page()).toBe(0);
    expect(page.filtered()).toHaveLength(1);
  });

  it('closes the filters without clearing their selection', () => {
    const page = fixture.componentInstance;
    page.setStateFilter('passed');
    page.filtersOpen.set(true);
    fixture.detectChanges();
    const close = [...document.querySelectorAll<HTMLButtonElement>('button')].find(
      button => button.textContent?.trim() === 'Cerrar',
    );
    expect(close).toBeTruthy();
    close?.click();
    fixture.detectChanges();
    expect(page.filtersOpen()).toBe(false);
    expect(page.stateFilter()).toBe('passed');
  });

  it('orders attempted challenges by their latest attempt before paginating', () => {
    const original = value();
    const older = challenge('older');
    const newer = challenge('newer');
    older.attempts[0].startedAt = '2026-10-01T10:00:00Z';
    newer.attempts[0].startedAt = '2026-10-10T10:00:00Z';
    older.attempts.push({
      ...older.attempts[0],
      attemptId: 'latest',
      startedAt: '2026-11-01T10:00:00Z',
    });
    value.set({ ...original, challenges: [challenge('empty', false), newer, older] });

    expect(fixture.componentInstance.pageRows().map(item => item.challengeId)).toEqual([
      'older',
      'newer',
    ]);
    value.set(original);
  });

  it('restores the challenge page when returning from feedback', () => {
    fixture.componentRef.setInput('challengeId', '9');
    fixture.detectChanges();
    expect(fixture.componentInstance.page()).toBe(1);
    expect(fixture.componentInstance.pageRows().map(item => item.challengeId)).toContain('9');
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
    expect(page.pageRows()).toHaveLength(6);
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

  describe('gradebook layout', () => {
    const base = value();
    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const rich = (
      id: string,
      changes: Partial<CourseGradeChallenge> = {},
    ): CourseGradeChallenge => ({
      ...challenge(id),
      ...changes,
    });

    afterEach(() => value.set(base));

    const useChallenges = (challenges: CourseGradeChallenge[]): void => {
      value.set({ ...base, challenges });
      fixture.detectChanges();
    };

    it('shows one table row per attempted challenge instead of the attempts themselves', () => {
      expect(root().querySelector('app-student-attempts-table')).not.toBeNull();
      expect(root().querySelectorAll('tbody tr')).toHaveLength(8);
      expect(root().querySelector('section app-cohort-grade-breakdown')).toBeNull();
    });

    it('switches the same challenges to cards with the view toggle', () => {
      fixture.componentInstance.setMode('cards');
      fixture.detectChanges();
      expect(root().querySelector('table')).toBeNull();
      expect(root().querySelectorAll('ul.cards > li')).toHaveLength(6);
    });

    it('keeps the chosen view for the next visit', () => {
      fixture.componentInstance.setMode('cards');
      expect(localStorage.getItem('tpi.view.courses.myAttempts')).toContain('cards');
    });

    it('opens the drawer with only the clicked challenge attempts', () => {
      const page = fixture.componentInstance;
      page.open('3');
      fixture.detectChanges();
      expect(page.selected()?.challengeId).toBe('3');
      expect(root().querySelector('.drawer-counter')?.textContent?.trim()).toBe('Challenge 3');
      expect(page.selectedBreakdown()?.challenges.map(item => item.challengeId)).toEqual(['3']);
    });

    it('opens the drawer when the eye button of a row is pressed', () => {
      root().querySelector<HTMLButtonElement>('button.row-detail[data-challenge="2"]')!.click();
      fixture.detectChanges();
      expect(fixture.componentInstance.selectedId()).toBe('2');
    });

    it('hides the course summary inside the drawer breakdown', () => {
      fixture.componentInstance.open('1');
      fixture.detectChanges();
      expect(document.querySelector('app-cohort-grade-breakdown .summary-banner')).toBeNull();
    });

    it('closes the drawer and forgets the selection', () => {
      const page = fixture.componentInstance;
      page.open('1');
      page.close();
      expect(page.selected()).toBeNull();
      expect(page.selectedBreakdown()).toBeNull();
    });

    it('walks to the next and previous challenge from the drawer', () => {
      const page = fixture.componentInstance;
      page.open('4');
      page.step(1);
      expect(page.selectedId()).toBe('5');
      page.step(-1);
      page.step(-1);
      expect(page.selectedId()).toBe('3');
    });

    it('does not walk past the first or the last challenge', () => {
      const page = fixture.componentInstance;
      page.open('0');
      page.step(-1);
      expect(page.selectedId()).toBe('0');
      page.open('9');
      page.step(1);
      expect(page.selectedId()).toBe('9');
    });

    it('moves the table to the page of the challenge reached from the drawer', () => {
      const page = fixture.componentInstance;
      page.open('7');
      page.step(1);
      expect(page.page()).toBe(1);
      page.step(-1);
      expect(page.page()).toBe(0);
    });

    it('shows the selected challenge name in the drawer navigation', () => {
      fixture.componentInstance.open('2');
      fixture.detectChanges();
      expect(document.body.querySelector('.drawer-counter')?.textContent?.trim()).toBe(
        'Challenge 2',
      );
    });

    it('opens the drawer of the challenge named by the route', () => {
      fixture.componentRef.setInput('challengeId', '6');
      fixture.detectChanges();
      expect(fixture.componentInstance.selected()?.challengeId).toBe('6');
    });

    it('ignores a route challenge that has no attempts', () => {
      fixture.componentRef.setInput('challengeId', 'empty');
      fixture.detectChanges();
      expect(fixture.componentInstance.selected()).toBeNull();
    });

    it('filters the challenges by state', () => {
      useChallenges([
        rich('a', { verdict: 'PASSED', status: 'COMPLETED', countedScore: 90 }),
        rich('b', { verdict: 'FAILED', status: 'FAILED', countedScore: 20 }),
        rich('c'),
      ]);
      const page = fixture.componentInstance;
      page.stateFilter.set('failed');
      expect(page.filtered().map(item => item.challengeId)).toEqual(['b']);
      page.stateFilter.set('ALL');
      expect(page.filtered()).toHaveLength(3);
    });

    it('filters the challenges by type', () => {
      useChallenges([rich('p'), rich('t', { contentType: 'THEORETICAL' })]);
      const page = fixture.componentInstance;
      page.typeFilter.set('THEORETICAL');
      expect(page.filtered().map(item => item.challengeId)).toEqual(['t']);
      page.typeFilter.set('PRACTICAL');
      expect(page.filtered().map(item => item.challengeId)).toEqual(['p']);
    });

    it('clears search, state and type filters together', () => {
      const page = fixture.componentInstance;
      page.search.set('zzz');
      page.stateFilter.set('passed');
      page.typeFilter.set('THEORETICAL');
      expect(page.filtering()).toBe(true);
      page.clearFilters();
      expect(page.filtering()).toBe(false);
      expect(page.filtered()).toHaveLength(10);
    });

    describe('filters and pagination (review #1745)', () => {
      /** Ten attempted challenges: 0-3 theoretical and failed, the rest practical and running. */
      const mixed = (): void =>
        useChallenges(
          Array.from({ length: 10 }, (_, index) =>
            index < 4
              ? rich(String(index), {
                  contentType: 'THEORETICAL',
                  verdict: 'FAILED',
                  status: 'FAILED',
                })
              : rich(String(index)),
          ),
        );

      it.each([
        ['state', (page: CohortAttemptsPageComponent) => page.setStateFilter('failed')],
        ['type', (page: CohortAttemptsPageComponent) => page.setTypeFilter('THEORETICAL')],
        ['search', (page: CohortAttemptsPageComponent) => page.setSearch('Challenge 1')],
      ] as const)(
        'goes back to the first page when the %s filter shrinks the list',
        (_f, apply) => {
          mixed();
          const page = fixture.componentInstance;
          page.setPage(1);
          expect(page.page()).toBe(1);

          apply(page);
          fixture.detectChanges();

          expect(page.page()).toBe(0);
          expect(page.pageRows().length).toBeGreaterThan(0);
          expect(root().querySelectorAll('tbody tr').length).toBe(page.pageRows().length);
        },
      );

      it('never leaves the table blank with results on a page that no longer exists', () => {
        mixed();
        const page = fixture.componentInstance;
        page.setPage(1);
        page.setTypeFilter('THEORETICAL');
        fixture.detectChanges();

        expect(page.filtered()).toHaveLength(4);
        expect(page.pageRows().map(item => item.challengeId)).toEqual(['0', '1', '2', '3']);
        expect(root().querySelector('generic-empty-state')).toBeNull();
      });

      it('goes back to the first page in cards mode too', () => {
        mixed();
        const page = fixture.componentInstance;
        page.setMode('cards');
        page.setPage(1);
        page.setStateFilter('failed');
        expect(page.page()).toBe(0);
        expect(page.pageRows()).toHaveLength(4);
      });

      it('closes the drawer for real when a filter hides the open challenge', () => {
        mixed();
        const page = fixture.componentInstance;
        page.open('7');
        page.setTypeFilter('THEORETICAL');

        expect(page.selectedId()).toBeNull();
        expect(page.selected()).toBeNull();
      });

      it('does not reopen the hidden challenge when the filters are cleared', () => {
        mixed();
        const page = fixture.componentInstance;
        page.open('7');
        page.setStateFilter('failed');
        page.clearFilters();

        expect(page.selected()).toBeNull();
      });

      it('keeps the drawer open when the filter still shows its challenge', () => {
        mixed();
        const page = fixture.componentInstance;
        page.open('2');
        page.setTypeFilter('THEORETICAL');

        expect(page.selected()?.challengeId).toBe('2');
        expect(page.selectedIndex()).toBe(2);
      });

      it('keeps the drawer open while the search still matches it', () => {
        mixed();
        const page = fixture.componentInstance;
        page.open('5');
        page.setSearch('Challenge 5');
        expect(page.selected()?.challengeId).toBe('5');
        page.setSearch('Challenge 9');
        expect(page.selected()).toBeNull();
      });

      it('opens the route challenge even when a filter set earlier hides it', () => {
        mixed();
        const page = fixture.componentInstance;
        page.setTypeFilter('THEORETICAL');
        fixture.componentRef.setInput('challengeId', '8');
        fixture.detectChanges();

        expect(page.selected()?.challengeId).toBe('8');
        expect(page.selectedIndex()).toBe(-1);
      });

      it('hides the walk buttons for a challenge the filtered list does not show', () => {
        mixed();
        const page = fixture.componentInstance;
        page.setTypeFilter('THEORETICAL');
        fixture.componentRef.setInput('challengeId', '8');
        fixture.detectChanges();

        expect(document.querySelector('[data-nav="next"]')).toBeNull();
        expect(document.body.textContent).not.toContain('Desafío 0 de');
      });

      it('shows the walk buttons again for a challenge the list shows', () => {
        mixed();
        const page = fixture.componentInstance;
        page.open('1');
        fixture.detectChanges();

        expect(document.querySelector('[data-nav="next"]')).not.toBeNull();
      });
    });

    it('offers every state and type filter in Spanish', () => {
      const page = fixture.componentInstance;
      expect(page.stateOptions().map(option => option.value)).toEqual([
        'ALL',
        'passed',
        'failed',
        'pendingCorrection',
        'inProgress',
      ]);
      expect(page.typeOptions().map(option => option.label)).toEqual([
        'Todos los tipos',
        'Teórico',
        'Práctico',
      ]);
    });

    it('adds up the experience and coins of the whole course', () => {
      useChallenges([
        rich('a', { xp: 120, coins: 15 }),
        rich('b', { xpReward: 30, xp: 999, coinsReward: 5 }),
        rich('c', { xp: null, coins: null }),
      ]);
      expect(fixture.componentInstance.totals()).toEqual({ xp: 150, coins: 20 });
      expect(root().querySelector('[data-total="xp"]')?.textContent?.trim()).toBe('150');
      expect(root().querySelector('[data-total="coins"]')?.textContent?.trim()).toBe('20');
    });

    it('never subtracts negative rewards from the totals', () => {
      useChallenges([rich('a', { xp: -10, coins: -3 }), rich('b', { xp: 5, coins: 1 })]);
      expect(fixture.componentInstance.totals()).toEqual({ xp: 5, coins: 1 });
    });

    it('shows the course score and status once, above the table', () => {
      value.set({ ...base, challenges: [rich('a')], finalScore: 72, status: 'APPROVED' });
      fixture.detectChanges();
      const summary = root().querySelector('.course-summary')!;
      expect(summary.textContent).toContain('Aprobado');
      expect(summary.querySelector('.final.passed')).not.toBeNull();
      expect(fixture.componentInstance.isClosed()).toBe(true);
    });

    it('treats a course still in progress as open', () => {
      expect(fixture.componentInstance.isClosed()).toBe(false);
      expect(fixture.componentInstance.finalLabel()).toBeNull();
    });

    it('hides the summary while the history fails to load', () => {
      error.set(new Error('offline'));
      fixture.detectChanges();
      expect(root().querySelector('.course-summary')).toBeNull();
    });

    it('shows the plain empty state when the student has no attempts yet', () => {
      useChallenges([rich('x', { attempts: [], attemptsUsed: 0 })]);
      expect(root().textContent).toContain('Todavía no tenés intentos');
    });
  });
});
