// @vitest-environment jsdom
import '@angular/compiler';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { EMPTY, Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { TokenStoreService } from '../../../core/services/token-store.service';
import { PendingSurvey } from './survey.models';
import { SurveysService } from './surveys.service';
import { pendingSurveyGuard } from './pending-survey.guard';

describe('pendingSurveyGuard', () => {
  let mockTokenStore: { roles: ReturnType<typeof vi.fn> };
  let mockSurveysService: {
    refreshPendingSurveys: ReturnType<typeof vi.fn>;
    watchForNewPendingSurveys: ReturnType<typeof vi.fn>;
    pendingSurveysKnown: ReturnType<typeof vi.fn>;
    hasPendingSurveys: ReturnType<typeof vi.fn>;
  };
  const survey: PendingSurvey = {
    surveyId: 's-1',
    cohortId: 'cohort-101',
    subjectName: 'PROGRAMACIÓN III',
    title: 'Encuesta',
    description: 'Desc',
    archivedAt: '2026-10-17',
  };

  const dummyRoute = {} as ActivatedRouteSnapshot;
  const createState = (url: string): RouterStateSnapshot => ({ url }) as RouterStateSnapshot;

  beforeEach(() => {
    mockTokenStore = {
      roles: vi.fn(),
    };
    mockSurveysService = {
      refreshPendingSurveys: vi.fn(),
      watchForNewPendingSurveys: vi.fn(() => EMPTY),
      // The first check of a session: nothing is known yet.
      pendingSurveysKnown: vi.fn(() => false),
      hasPendingSurveys: vi.fn(() => false),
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

  it('redirects student to survey response page when there are pending surveys and target is not surveys', () =>
    new Promise<void>(done => {
      mockTokenStore.roles.mockReturnValue(['STUDENT']);
      mockSurveysService.refreshPendingSurveys.mockReturnValue(
        of([
          {
            surveyId: 's-1',
            cohortId: 'cohort-101',
            subjectName: 'PROGRAMACIÓN III',
            title: 'Encuesta',
            description: 'Desc',
            archivedAt: '2026-10-17',
          },
        ]),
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
  describe('once the student is known to have no pending survey', () => {
    let router: Router;
    let navigateByUrl: ReturnType<typeof vi.spyOn>;
    let currentUrl: string;

    beforeEach(() => {
      mockTokenStore.roles.mockReturnValue(['STUDENT']);
      mockSurveysService.pendingSurveysKnown.mockReturnValue(true);
      router = TestBed.inject(Router);
      navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      currentUrl = '/courses/cohort-200/general';
      vi.spyOn(router, 'url', 'get').mockImplementation(() => currentUrl);
    });

    const activate = (url = '/courses/cohort-200/grades'): unknown =>
      TestBed.runInInjectionContext(() => pendingSurveyGuard(dummyRoute, createState(url)));

    it('lets the navigation through without waiting for the check', () => {
      const check = new Subject<PendingSurvey[]>();
      mockSurveysService.watchForNewPendingSurveys.mockReturnValue(check);

      expect(activate()).toBe(true);

      expect(mockSurveysService.refreshPendingSurveys).not.toHaveBeenCalled();
      expect(check.observed).toBe(true);
      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('redirects to the survey when the background check finds a new one', () => {
      const check = new Subject<PendingSurvey[]>();
      mockSurveysService.watchForNewPendingSurveys.mockReturnValue(check);
      activate();

      check.next([survey]);

      expect(navigateByUrl).toHaveBeenCalledOnce();
      const [target] = vi.mocked(router.navigateByUrl).mock.calls[0];
      expect(String(target)).toBe('/courses/cohort-101/survey');
    });

    it('does not pull the student back to the survey after leaving the courses', () => {
      const check = new Subject<PendingSurvey[]>();
      mockSurveysService.watchForNewPendingSurveys.mockReturnValue(check);
      activate();
      currentUrl = '/dashboard';

      check.next([survey]);

      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('waits for the check again while a survey is known to be pending', () =>
      new Promise<void>(done => {
        mockSurveysService.hasPendingSurveys.mockReturnValue(true);
        mockSurveysService.refreshPendingSurveys.mockReturnValue(of([survey]));

        (activate() as Observable<boolean | UrlTree>).subscribe(val => {
          expect(String(val)).toBe('/courses/cohort-101/survey');
          expect(mockSurveysService.watchForNewPendingSurveys).not.toHaveBeenCalled();
          done();
        });
      }));
  });
});
