import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';

import { PracticalReviewPageComponent } from './practical-review-page.component';

const motor = (patch: Record<string, unknown> = {}): Record<string, unknown> => ({
  attempt_id: 'a1',
  challenge_id: 'c1',
  attempt_number: 1,
  status: 'COMPLETED',
  score: 8,
  verdict: 'PASSED',
  closure_reason: null,
  ...patch,
});

describe('PracticalReviewPageComponent', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<PracticalReviewPageComponent>;
  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  const open = async (query: Record<string, string> = { challengeId: 'c1' }): Promise<void> => {
    TestBed.configureTestingModule({
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ attemptId: 'a1' }),
              queryParamMap: convertToParamMap(query),
            },
            paramMap: of(convertToParamMap({ attemptId: 'a1' })),
            queryParamMap: of(convertToParamMap(query)),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PracticalReviewPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
  };

  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  afterEach(() => http.verify({ ignoreCancelled: true }));

  beforeEach(() => TestBed.resetTestingModule());

  it('shows "not available" and calls nothing when the challenge id is missing', async () => {
    await open({});
    http.expectNone(() => true);
    expect(text()).toContain('practicalReview.states.unavailable.title');
  });

  it('shows "not available" on 404 without revealing anything', async () => {
    await open();
    http
      .expectOne('/api/engine-challenge/challenges/c1/intentos/a1')
      .flush({}, { status: 404, statusText: 'Not Found' });
    http.match(req => req.url.includes('/attempts/me')).forEach(req => req.flush({ content: [] }));
    await settle();
    expect(text()).toContain('practicalReview.states.unavailable.title');
    http.expectNone(req => req.url.includes('/practical-challenge/'));
  });

  it('does not call Practical while Motor hides the grade', async () => {
    await open();
    http
      .expectOne('/api/engine-challenge/challenges/c1/intentos/a1')
      .flush(motor({ score: null, verdict: null }));
    http.match(req => req.url.includes('/attempts/me')).forEach(req => req.flush({ content: [] }));
    await settle();
    expect(text()).toContain('practicalReview.states.hidden.title');
    http.expectNone(req => req.url.includes('/practical-challenge/'));
  });

  it('keeps the grade visible when the technical read fails and the rubric is null', async () => {
    await open();
    http.expectOne('/api/engine-challenge/challenges/c1/intentos/a1').flush(motor());
    http.match(req => req.url.includes('/attempts/me')).forEach(req => req.flush({ content: [] }));
    await settle();
    http
      .expectOne('/api/practical-challenge/attempts/a1/correction')
      .flush({}, { status: 503, statusText: 'Unavailable' });
    http.expectOne('/api/practical-challenge/attempts/a1/submission').flush({
      attempt_id: 'a1',
      files_available: false,
      elapsed_to_submission_ms: 60000,
    });
    await settle();
    expect(text()).toContain('practicalReview.metrics.verdict.PASSED');
    expect(text()).toContain('practicalReview.technical.failed');
    expect(text()).toContain('practicalReview.delivery.elapsed');
    http.expectNone(req => req.url.endsWith('/submission/files'));
  });

  it('renders findings, breakdown, telemetry and a null rubric from the correction', async () => {
    await open();
    http.expectOne('/api/engine-challenge/challenges/c1/intentos/a1').flush(motor());
    http.match(req => req.url.includes('/attempts/me')).forEach(req => req.flush({ content: [] }));
    await settle();
    http.expectOne('/api/practical-challenge/attempts/a1/correction').flush({
      attempt_id: 'a1',
      status: 'COMPLETED',
      quality: 0,
      feedback_items: [
        {
          severity: 'ERROR',
          dimension: 'CORRECTNESS',
          message: 'texto del back',
          message_key: 'feedback.case.failed',
          code: 'PRACTICAL_FEEDBACK_CASE_FAILED',
          params: { caseName: 'empty' },
        },
      ],
      dimensions: [
        {
          dimension: 'CORRECTNESS',
          state: 'COMPLETED',
          sub_score: 30,
          weight: 50,
          contribution: 15,
          evidence: { tests_passed: 3, tests_total: 10, failed_cases: ['empty'] },
        },
      ],
      rubric: null,
      evaluated_at: '2026-10-09T12:00:00Z',
    });
    http
      .expectOne('/api/practical-challenge/attempts/a1/submission')
      .flush({ attempt_id: 'a1', files_available: true });
    await settle();
    expect(text()).toContain('practicalReview.breakdown.title');
    expect(text()).toContain('practicalReview.telemetry.title');
    expect(text()).toContain('practicalReview.findings.title');
    expect(text()).toContain('practicalReview.rubric.unavailable');
    expect(text()).toContain('practicalReview.technical.evaluatedAt');
  });
});
