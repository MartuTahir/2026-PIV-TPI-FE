// @vitest-environment jsdom
import '@angular/compiler';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree } from '@angular/router';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { TokenStoreService } from '../../../core/services/token-store.service';
import { SurveysService } from './surveys.service';
import { pendingSurveyGuard } from './pending-survey.guard';

describe('pendingSurveyGuard', () => {
  let mockTokenStore: { roles: ReturnType<typeof vi.fn> };
  let mockSurveysService: { refreshPendingSurveys: ReturnType<typeof vi.fn> };

  const dummyRoute = {} as ActivatedRouteSnapshot;
  const createState = (url: string): RouterStateSnapshot => ({ url }) as RouterStateSnapshot;
  const daysAgo = (days: number): string =>
    new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const pendingSurvey = (cohortId: string, archivedAt: string): object => ({
    surveyId: 's-' + cohortId,
    cohortId,
    subjectName: 'PROGRAMACIÓN III',
    title: 'Encuesta',
    description: 'Desc',
    archivedAt,
  });

  beforeEach(() => {
    mockTokenStore = {
      roles: vi.fn(),
    };
    mockSurveysService = {
      refreshPendingSurveys: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: TokenStoreService, useValue: mockTokenStore },
        { provide: SurveysService, useValue: mockSurveysService },
      ],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('allows non-student roles to proceed without checking surveys', () => {
    mockTokenStore.roles.mockReturnValue(['PROFESSOR']);

    const result = TestBed.runInInjectionContext(() =>
      pendingSurveyGuard(dummyRoute, createState('/dashboard')),
    );

    expect(result).toBe(true);
    expect(mockSurveysService.refreshPendingSurveys).not.toHaveBeenCalled();
  });

  it('allows student to proceed when there are no pending surveys', () =>
    new Promise<void>(done => {
      mockTokenStore.roles.mockReturnValue(['STUDENT']);
      mockSurveysService.refreshPendingSurveys.mockReturnValue(of([]));

      const result = TestBed.runInInjectionContext(() =>
        pendingSurveyGuard(dummyRoute, createState('/dashboard')),
      ) as Observable<boolean | UrlTree>;

      result.subscribe(val => {
        expect(val).toBe(true);
        done();
      });
    }));

  it('allows student to proceed if target URL is already a survey route', () => {
    mockTokenStore.roles.mockReturnValue(['STUDENT']);

    const result = TestBed.runInInjectionContext(() =>
      pendingSurveyGuard(dummyRoute, createState('/courses/cohort-101/survey')),
    );

    expect(result).toBe(true);
    expect(mockSurveysService.refreshPendingSurveys).not.toHaveBeenCalled();
  });

  it('redirects student to the survey once its grace period is over', () =>
    new Promise<void>(done => {
      mockTokenStore.roles.mockReturnValue(['STUDENT']);
      mockSurveysService.refreshPendingSurveys.mockReturnValue(
        of([pendingSurvey('cohort-101', daysAgo(6))]),
      );

      const result = TestBed.runInInjectionContext(() =>
        pendingSurveyGuard(dummyRoute, createState('/dashboard')),
      ) as Observable<boolean | UrlTree>;

      result.subscribe(val => {
        expect(val instanceof UrlTree).toBe(true);
        expect((val as UrlTree).toString()).toBe('/courses/cohort-101/survey');
        done();
      });
    }));

  it('sends the student to the overdue survey, not to a recent one listed first', () =>
    new Promise<void>(done => {
      mockTokenStore.roles.mockReturnValue(['STUDENT']);
      mockSurveysService.refreshPendingSurveys.mockReturnValue(
        of([pendingSurvey('recent', daysAgo(1)), pendingSurvey('old', daysAgo(9))]),
      );

      const result = TestBed.runInInjectionContext(() =>
        pendingSurveyGuard(dummyRoute, createState('/dashboard')),
      ) as Observable<boolean | UrlTree>;

      result.subscribe(val => {
        expect((val as UrlTree).toString()).toBe('/courses/old/survey');
        done();
      });
    }));

  it('lets the student through while the survey is within its grace period', () =>
    new Promise<void>(done => {
      mockTokenStore.roles.mockReturnValue(['STUDENT']);
      mockSurveysService.refreshPendingSurveys.mockReturnValue(
        of([pendingSurvey('cohort-101', daysAgo(2))]),
      );

      const result = TestBed.runInInjectionContext(() =>
        pendingSurveyGuard(dummyRoute, createState('/dashboard')),
      ) as Observable<boolean | UrlTree>;

      result.subscribe(val => {
        expect(val).toBe(true);
        done();
      });
    }));

  it('lets the student through when the pending surveys cannot be checked', () =>
    new Promise<void>(done => {
      mockTokenStore.roles.mockReturnValue(['STUDENT']);
      mockSurveysService.refreshPendingSurveys.mockReturnValue(
        throwError(() => new Error('Service unavailable')),
      );

      const result = TestBed.runInInjectionContext(() =>
        pendingSurveyGuard(dummyRoute, createState('/dashboard')),
      ) as Observable<boolean | UrlTree>;

      result.subscribe(val => {
        expect(val).toBe(true);
        done();
      });
    }));
});
