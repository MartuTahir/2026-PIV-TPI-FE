import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';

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
  const cohorts = { value: signal(undefined), hasValue: (): boolean => false };
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const storage = { getItem: vi.fn(() => null), setItem: vi.fn() };
  afterEach(() => vi.unstubAllGlobals());

  beforeEach(() => {
    storage.setItem.mockClear();
    vi.stubGlobal('localStorage', storage);
    value.set(data);
    loading.set(false);
    error.set(undefined);
    reload.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideFakeI18n(),
        {
          provide: MyAttemptsService,
          useValue: { resource: (): typeof resource => resource },
        },
        {
          provide: CoursesService,
          useValue: { getMyCohortsResource: (): typeof cohorts => cohorts },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({}) },
            queryParamMap: of(convertToParamMap({})),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(MyAttemptsPageComponent);
    fixture.detectChanges();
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
    expect(root().textContent).toContain('myAttempts.loading');
    loading.set(false);
    value.set({ ...data, data: [], pagination: { ...data.pagination, totalItems: 0 } });
    fixture.detectChanges();
    expect(root().textContent).toContain('myAttempts.emptyTitle');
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
});
