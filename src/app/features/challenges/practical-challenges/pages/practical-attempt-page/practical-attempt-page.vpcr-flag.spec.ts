import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../../core/auth/auth.service';
import { authInterceptor } from '../../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../core/services/toast.service';
import { ChallengeType, ResolutionMode } from '../../data-access/practical-challenges.models';
import { PracticalChallengesService } from '../../data-access/practical-challenges.service';
import { VPCR_ENABLED } from '../../data-access/vpcr.flag';
import { provideChallengeRetestStub } from '../../retest/data-access/challenge-retest.testing';
import { AttemptEntryComponent } from '../attempt-entry/attempt-entry.component';
import { ReviewAttemptPageComponent } from '../review-attempt-page/review-attempt-page.component';
import { SqlAttemptComponent } from '../sql-attempt/sql-attempt.component';

import { PracticalAttemptPageComponent } from './practical-attempt-page.component';

const ATTEMPT = 'attempt-1';
const CHALLENGE = 'challenge-1';

@Component({ selector: 'app-attempt-entry', template: 'launch page' })
class EntryStub {
  readonly starting = input(false);
  readonly keepLaunch = input(false);
  readonly attemptId = input<string>();
  readonly attemptResource = input<unknown>();
  readonly challengeResource = input<unknown>();
}

@Component({ selector: 'app-sql-attempt', template: 'sql workspace' })
class SqlStub {
  readonly attemptId = input<string>();
  readonly summaryLink = input<unknown>(null);
}

@Component({ selector: 'app-review-attempt-page', template: 'review screen' })
class ReviewStub {
  readonly attemptId = input<string>();
}

/** A read the page can hold, shaped like the resource it injects. */
function resourceOf<T>(value: T | undefined): unknown {
  return {
    hasValue: () => value !== undefined,
    value: () => value,
    isLoading: () => false,
    error: () => undefined,
    status: () => (value === undefined ? 'error' : 'resolved'),
    reload: () => false,
  };
}

/** The page over a VPCR attempt, with the feature flag set by the caller. */
function configurePage(vpcrEnabled: boolean): void {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    imports: [PracticalAttemptPageComponent],
    providers: [
      provideHttpClient(withInterceptors([authInterceptor, caseConverterInterceptor])),
      provideHttpClientTesting(),
      provideSpanishI18n(),
      provideRouter([]),
      provideChallengeRetestStub(),
      { provide: AuthService, useValue: { clearLocalSession: vi.fn() } },
      {
        provide: ToastService,
        useValue: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
      },
      {
        // The attempt and its challenge come from the service as resources: canned values keep
        // the type (a virtual peer review) controlled by this spec.
        provide: PracticalChallengesService,
        useValue: {
          attemptContextResource: (): unknown =>
            resourceOf({
              id: ATTEMPT,
              practicalChallengeId: CHALLENGE,
              resolutionMode: ResolutionMode.Inline,
            }),
          challengeContextResource: (): unknown =>
            resourceOf({ id: CHALLENGE, type: ChallengeType.VirtualPeerCodeReview }),
        },
      },
      { provide: VPCR_ENABLED, useValue: vpcrEnabled },
    ],
  });
  TestBed.overrideComponent(PracticalAttemptPageComponent, {
    remove: {
      imports: [AttemptEntryComponent, SqlAttemptComponent, ReviewAttemptPageComponent],
    },
    add: { imports: [EntryStub, SqlStub, ReviewStub] },
  });
}

describe('PracticalAttemptPageComponent and the VPCR feature flag', () => {
  let fixture: ComponentFixture<PracticalAttemptPageComponent>;
  let http: HttpTestingController;

  const open = (vpcrEnabled: boolean): void => {
    configurePage(vpcrEnabled);
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(PracticalAttemptPageComponent);
    fixture.componentRef.setInput('attemptId', ATTEMPT);
    fixture.detectChanges();
  };

  afterEach(() => {
    fixture.destroy();
    // The other reads of the page are not this spec's business: they are dropped, not answered.
    http.match(() => true);
    http.verify();
  });

  it('opens the review screen for a VPCR attempt while the flag is on', () => {
    open(true);

    expect(fixture.componentInstance.isVirtualPeerReview()).toBe(true);
    expect(fixture.debugElement.query(By.css('app-review-attempt-page'))).not.toBeNull();
  });

  it('keeps a VPCR attempt on the launch view while the flag is off', () => {
    open(false);

    // Same attempt, same challenge type: the flag alone decides that the review screens are
    // unreachable in a production build.
    expect(fixture.componentInstance.isVirtualPeerReview()).toBe(false);
    expect(fixture.debugElement.query(By.css('app-review-attempt-page'))).toBeNull();
  });
});
