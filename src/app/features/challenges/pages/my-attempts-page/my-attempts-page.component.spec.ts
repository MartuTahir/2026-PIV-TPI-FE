import { AttemptLifeOutcomeService } from '../../data-access/attempt-life-outcome.service';
import { AttemptLifeOutcomeState } from '../../data-access/attempt-life-outcome.models';
import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { BehaviorSubject, Observable, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../core/models/problem-details.model';

import { MyAttemptsPage } from '../../data-access/my-attempts.models';
import { MyAttemptsService } from '../../data-access/my-attempts.service';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { MyAttemptsPageComponent } from './my-attempts-page.component';

const data: MyAttemptsPage = {
  data: [
    {
      challengeId: 'c1',
      courseId: 'course1',
      title: 'Arrays',
      type: 'THEORETICAL',
      detail: {
        attemptId: 'a1',
        attemptNumber: 2,
        status: 'COMPLETED',
        startedAt: null,
        submittedAt: null,
        completedAt: null,
        durationMinutes: null,
        score: 80,
        effectiveScore: 72,
        verdict: 'PASSED',
        closureReason: null,
        late: false,
      },
    },
  ],
  pagination: { page: 0, pageSize: 12, totalItems: 1, totalPages: 1 },
};

describe('MyAttemptsPageComponent', () => {
  let fixture: ComponentFixture<MyAttemptsPageComponent>;
  const value = signal<MyAttemptsPage | undefined>(data);
  const loading = signal(false);
  const error = signal<unknown>(undefined);
  const reload = vi.fn();
  const resource = {
    value: computed(() => {
      if (error()) throw new Error('Resource value unavailable');
      return value();
    }),
    hasValue: (): boolean => !error() && value() !== undefined,
    isLoading: loading,
    error,
    reload,
  };
  interface CohortsPage {
    content: { id: string; courseBaseName: string; settings?: null }[];
  }
  const cohortsValue = signal<CohortsPage | undefined>(undefined);
  const cohorts = {
    value: cohortsValue,
    hasValue: (): boolean => cohortsValue() !== undefined,
  };
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const params = new BehaviorSubject(convertToParamMap({}));
  const storage = { getItem: vi.fn(() => null), setItem: vi.fn() };
  afterEach(() => vi.unstubAllGlobals());

  beforeEach(() => {
    params.next(convertToParamMap({}));
    storage.setItem.mockClear();
    vi.stubGlobal('localStorage', storage);
    value.set(data);
    cohortsValue.set(undefined);
    loading.set(false);
    error.set(undefined);
    reload.mockClear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AttemptLifeOutcomeService,
          useValue: {
            resolve: (attemptId: string): Observable<AttemptLifeOutcomeState> =>
              of({
                kind: 'confirmed',
                attemptId,
                status: 'CONFIRMED_NO_LOSS',
                outcome: 'no-loss',
                lifeDelta: 0,
                reason: null,
                resultRevision: 1,
                confirmedAt: null,
              }),
          },
        },
        provideRouter([]),
        provideFakeI18n({
          'common.actions.backTo': 'Volver a {{ name }}',
          'navbar.items.roadmap': 'Roadmap',
        }),
        {
          provide: MyAttemptsService,
          useValue: { resource: (): typeof resource => resource },
        },
        {
          provide: CoursesService,
          useValue: {
            getMyCohortsResource: (): typeof cohorts => cohorts,
            getCohortById: (): Observable<{ courseBaseName: string }> =>
              of({ courseBaseName: 'Programación IV' }),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: params.value },
            queryParamMap: params.asObservable(),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(MyAttemptsPageComponent);
    fixture.detectChanges();
  });

  it('renders a working roadmap back link and keeps its context in the review action', () => {
    const world = '/roadmap/play/course1/unit1?roadmap=map2&node=n1#tower';
    params.next(
      convertToParamMap({
        returnUrl: world,
        returnSections: JSON.stringify([{ id: 'unit1', name: 'Unidad 1' }]),
      }),
    );
    fixture.detectChanges();
    const back = root().querySelector('app-back-link a');
    expect(back?.getAttribute('href')).toBe(world);
    expect(back?.textContent?.trim()).toBe('Roadmap');
    expect(back?.getAttribute('aria-label')).toBe('Volver a Roadmap');
    const review = root().querySelector<HTMLAnchorElement>(
      'a[href*="/challenges/theoretical/attempts/a1"]',
    );
    expect(review).not.toBeNull();
    const action = TestBed.inject(Router).parseUrl(review!.getAttribute('href')!);
    expect(action.queryParams['returnUrl']).toBe(world);
    expect(action.queryParams['returnViaAttempts']).toBe('true');
  });

  it('resumes a theoretical attempt with its course, so it can go back to the roadmap', () => {
    const [attempt] = data.data;
    value.set({
      ...data,
      data: [{ ...attempt, detail: { ...attempt.detail, status: 'STARTED' } }],
    });
    fixture.detectChanges();

    const resume = root().querySelector<HTMLAnchorElement>('a[href*="/attempts/a1"]');

    expect(resume).not.toBeNull();
    const action = TestBed.inject(Router).parseUrl(resume!.getAttribute('href')!);
    expect(action.queryParams['courseId']).toBe('course1');
  });

  it('offers no way back to the roadmap when the list was not opened from it', () => {
    expect(root().querySelector('app-back-link')?.textContent ?? '').not.toContain('Roadmap');
  });

  it('returns the focus to the page title after changing page', async () => {
    fixture.componentInstance.setPage(1);
    await fixture.whenStable();
    expect(document.activeElement).toBe(root().querySelector('app-page generic-title'));
  });

  it('shows the same attempt, effective grade and review action in both views', () => {
    const text = (): string => root().textContent ?? '';
    expect(text()).toContain('Arrays');
    expect(text()).toContain('72');
    expect(text()).toContain('80');
    expect(text()).toContain('myAttempts.review');
    fixture.componentInstance.setMode('cards');
    fixture.detectChanges();
    expect(text()).toContain('Arrays');
    expect(text()).toContain('72');
    expect(text()).toContain('80');
    expect(text()).toContain('myAttempts.review');
    expect(storage.setItem).toHaveBeenCalledWith('tpi.view.challenges.myAttempts', 'cards');
  });

  it('shows an error with retry instead of an empty history', () => {
    error.set(new Error('Unavailable'));
    value.set(undefined);
    fixture.detectChanges();
    expect(root().textContent).toContain('myAttempts.errorTitle');
    const buttons = Array.from(root().querySelectorAll('button'));
    buttons.find(button => button.textContent?.includes('myAttempts.retry'))?.click();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('shows loading and a distinct empty history', () => {
    loading.set(true);
    fixture.detectChanges();
    expect(root().querySelector('.skeletons')).not.toBeNull();
    loading.set(false);
    value.set({ ...data, data: [], pagination: { ...data.pagination, totalItems: 0 } });
    fixture.detectChanges();
    expect(root().textContent).toContain('myAttempts.emptyTitle');
  });

  it('recovers from an out-of-range page without claiming the history is empty or clearing filters', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    params.next(convertToParamMap({ page: '5', search: 'Arrays', type: 'THEORETICAL' }));
    value.set({ ...data, data: [], pagination: { ...data.pagination, page: 5 } });
    for (const mode of ['list', 'cards'] as const) {
      fixture.componentInstance.setMode(mode);
      fixture.detectChanges();
      expect(root().textContent).toContain('myAttempts.outOfRangeTitle');
      expect(root().textContent).toContain('myAttempts.outOfRangeBody');
      expect(root().textContent).not.toContain('myAttempts.emptyTitle');
      expect(root().textContent).not.toContain('myAttempts.filteredTitle');
      expect(root().textContent).not.toContain('myAttempts.range');
      expect(root().querySelector('generic-pagination')).toBeNull();
      expect(root().querySelector('.result-count')).toBeNull();
    }
    root().querySelector<HTMLButtonElement>('generic-empty-state button')?.click();
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { page: null },
        queryParamsHandling: 'merge',
      }),
    );
  });

  it('still shows no filter matches when the matching total is zero', () => {
    params.next(convertToParamMap({ search: 'Missing challenge' }));
    value.set({
      ...data,
      data: [],
      pagination: { ...data.pagination, totalItems: 0, totalPages: 0 },
    });
    fixture.detectChanges();
    expect(root().textContent).toContain('myAttempts.filteredTitle');
    expect(root().textContent).not.toContain('myAttempts.outOfRangeTitle');
  });

  it('resets pagination when a filter changes', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.setFilter('type', 'PRACTICAL');
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { type: 'PRACTICAL', page: null },
        queryParamsHandling: 'merge',
      }),
    );
  });

  it('updates search query through onSearchChange without triggering router navigation', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    fixture.componentInstance.onSearchChange('Recursion');
    expect(fixture.componentInstance.searchQuery()).toBe('Recursion');
    expect(navigate).not.toHaveBeenCalled();

    fixture.componentInstance.applySearch();
    expect(fixture.componentInstance.appliedSearchQuery()).toBe('Recursion');
    expect(fixture.componentInstance.query().search).toBe('Recursion');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('places the contextual help button beside the attempts title and never inside the heading', () => {
    const trigger = root().querySelector<HTMLButtonElement>('.title-row app-help-hint button');
    expect(trigger).not.toBeNull();
    expect(trigger?.getAttribute('aria-label')).toBe('core.helpHint.trigger');
    expect(trigger?.closest('h1, h2, h3, h4, generic-title')).toBeNull();
  });

  describe('course of each attempt (UUID-006)', () => {
    const text = (): string => root().textContent ?? '';
    const course = (row = 0): unknown => fixture.componentInstance.rows()[row]?.['course'];

    it('never shows the raw course id while the cohorts are unknown', () => {
      expect(course()).toBe('myAttempts.unknownCourse');
      expect(text()).not.toContain('course1');
    });

    it('never shows the raw course id in the cards either', () => {
      fixture.componentInstance.setMode('cards');
      fixture.detectChanges();
      expect(text()).toContain('myAttempts.unknownCourse');
      expect(text()).not.toContain('course1');
    });

    it('shows the course name when the student belongs to it', () => {
      cohortsValue.set({ content: [{ id: 'course1', courseBaseName: 'Programación IV' }] });
      fixture.detectChanges();
      expect(course()).toBe('Programación IV');
      expect(text()).toContain('Programación IV');
      expect(text()).not.toContain('myAttempts.unknownCourse');
    });

    it('labels a course the student no longer belongs to instead of showing its id', () => {
      cohortsValue.set({ content: [{ id: 'other-course', courseBaseName: 'Otra materia' }] });
      fixture.detectChanges();
      expect(course()).toBe('myAttempts.unknownCourse');
      expect(text()).not.toContain('course1');
      expect(text()).not.toContain('Otra materia');
    });

    it('labels each attempt on its own when only some courses are known', () => {
      value.set({
        ...data,
        data: [
          data.data[0],
          {
            ...data.data[0],
            courseId: 'course2',
            detail: { ...data.data[0].detail, attemptId: 'a2' },
          },
        ],
      });
      cohortsValue.set({ content: [{ id: 'course1', courseBaseName: 'Programación IV' }] });
      fixture.detectChanges();
      expect(course(0)).toBe('Programación IV');
      expect(course(1)).toBe('myAttempts.unknownCourse');
      expect(text()).not.toContain('course2');
    });
  });

  describe('error handling states', () => {
    it('shows auth error state with relogin button on 403 or access-denied ApiError', () => {
      const apiErr = new ApiError(
        {
          status: 403,
          type: 'https://example.com/access-denied',
          title: '',
          detail: '',
          instance: '',
          requestId: '',
        },
        'access-denied',
      );
      error.set(new Error('Http failure', { cause: apiErr }));
      fixture.detectChanges();

      expect(fixture.componentInstance.isAuthError()).toBe(true);
      expect(root().textContent).toContain('myAttempts.authErrorTitle');
      expect(root().textContent).toContain('myAttempts.relogin');
      expect(root().textContent).not.toContain('myAttempts.retry');
    });

    it('shows generic retry state on non-auth error (500)', () => {
      const apiErr = new ApiError(
        {
          status: 500,
          type: 'https://example.com/server-error',
          title: '',
          detail: '',
          instance: '',
          requestId: '',
        },
        null,
      );
      error.set(new Error('Http failure', { cause: apiErr }));
      fixture.detectChanges();

      expect(fixture.componentInstance.isAuthError()).toBe(false);
      expect(root().textContent).toContain('myAttempts.errorTitle');
      expect(root().textContent).toContain('myAttempts.retry');
      expect(root().textContent).not.toContain('myAttempts.authErrorTitle');
    });
  });
});
