import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpContext, HttpResourceRef, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { firstValueFrom } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { I18nPort } from '../../../../core/i18n';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { SKIP_CASE_CONVERSION } from '../../../../core/interceptors/case-converter.interceptor';

import { InlineAttemptService } from './inline-attempt.service';

/** What the resource asks the HTTP layer for. */
interface CapturedRequest {
  readonly url: string;
  readonly context?: HttpContext;
}

class HttpGenericServiceStub {
  readonly callbacks: (() => CapturedRequest | undefined)[] = [];

  resource<T>(urlOrRequestFn: () => CapturedRequest | undefined): HttpResourceRef<T | undefined> {
    this.callbacks.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }
}

describe('InlineAttemptService', () => {
  let http: HttpGenericServiceStub;
  let service: InlineAttemptService;

  beforeEach(() => {
    http = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: http }],
    });
    service = TestBed.inject(InlineAttemptService);
  });

  it('keeps the attempt read idle until an id is given', () => {
    const attemptId = signal<string | undefined>(undefined);

    TestBed.runInInjectionContext(() => service.viewResource(() => attemptId()));
    expect(http.callbacks[0]()).toBeUndefined();

    attemptId.set('attempt-1');
    expect(http.callbacks[0]()?.url).toBe('/practical-challenge/attempts/attempt-1/inline');
  });

  it('reads the attempt in its wire form, skipping the case conversion', () => {
    TestBed.runInInjectionContext(() => service.viewResource(() => 'attempt-1'));

    const request = http.callbacks[0]();
    expect(request?.url).toBe('/practical-challenge/attempts/attempt-1/inline');
    expect(request?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('keeps the global error toast quiet: the entry page handles the failure', () => {
    // A workspace attempt answers 409 not-inline-attempt on purpose, and the
    // page turns it into the desktop launch screen; any other failure shows
    // the page's own notice. A toast would repeat what the screen says.
    TestBed.runInInjectionContext(() => service.viewResource(() => 'attempt-1'));

    const request = http.callbacks[0]();
    expect(request?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('reads the result quietly only when the screen explains the failure itself', () => {
    TestBed.runInInjectionContext(() => service.resultResource(() => 'attempt-1', true));
    TestBed.runInInjectionContext(() => service.resultResource(() => 'attempt-1'));

    const [quiet, toasted] = http.callbacks.map(callback => callback());
    expect(quiet?.url).toBe('/practical-challenge/attempts/attempt-1/inline/result');
    expect(quiet?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(quiet?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(toasted?.context?.get(SKIP_ERROR_TOAST)).toBe(false);
  });
});

describe('InlineAttemptService HTTP submit', () => {
  let http: HttpTestingController;
  let service: InlineAttemptService;
  let i18n: I18nPort;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideFakeI18n()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(InlineAttemptService);
    i18n = TestBed.inject(I18nPort);
  });

  afterEach(() => http.verify());

  it('sends active UI language in Accept-Language on submit for es, en, pt and language changes, not on saveAnswer', async () => {
    for (const lang of ['es', 'en', 'pt'] as const) {
      await i18n.setLang(lang);
      const pending = firstValueFrom(service.submit('attempt-1', true));
      const submitReq = http.expectOne('/api/practical-challenge/attempts/attempt-1/answer/submit');
      expect(submitReq.request.headers.get('Accept-Language')).toBe(lang);
      submitReq.flush({ status: 'COMPLETED', verdict: 'PASSED', score: 100 });
      await pending;
    }

    const savePending = firstValueFrom(
      service.saveAnswer('attempt-1', 1, { bugRanges: [], blanks: { b1: 'answer' } }, true),
    );
    const saveReq = http.expectOne('/api/practical-challenge/attempts/attempt-1/answer');
    expect(saveReq.request.headers.has('Accept-Language')).toBe(false);
    saveReq.flush({ revision: 2, saved_at: '2026-11-16T00:00:00Z' });
    await savePending;
  });
});
