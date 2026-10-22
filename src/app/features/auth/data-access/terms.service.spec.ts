import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../core/i18n/i18n-testing';
import { TermsService } from './terms.service';

const TERMS_URL = (req: { url: string }): boolean => req.url === '/api/users/public/legal/terms';

const enabledFlag = signal(true);

@Component({ selector: 'app-always-consumer', template: '' })
class AlwaysConsumer {
  readonly terms = inject(TermsService).currentTermsResource();
}

@Component({ selector: 'app-gated-consumer', template: '' })
class GatedConsumer {
  readonly terms = inject(TermsService).currentTermsResource(() => enabledFlag());
}

describe('TermsService.currentTermsResource', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    enabledFlag.set(true);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideFakeI18n()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shares a single GET /legal/terms between every live consumer', () => {
    const first = TestBed.createComponent(AlwaysConsumer);
    const second = TestBed.createComponent(GatedConsumer);
    TestBed.tick();

    expect(first.componentInstance.terms).toBe(second.componentInstance.terms);
    http.expectOne(TERMS_URL).flush({ versionCode: 'v1.0.0' });
  });

  it('stays idle while the only consumer is disabled, and fetches once it is enabled', () => {
    enabledFlag.set(false);
    TestBed.createComponent(GatedConsumer);
    TestBed.tick();
    http.expectNone(TERMS_URL);

    enabledFlag.set(true);
    TestBed.tick();
    http.expectOne(TERMS_URL).flush({ versionCode: 'v1.0.0' });
  });

  it('goes idle again once the consumer that wanted it is destroyed', () => {
    enabledFlag.set(false);
    TestBed.createComponent(GatedConsumer);
    const always = TestBed.createComponent(AlwaysConsumer);
    TestBed.tick();
    http.expectOne(TERMS_URL);
    const terms = always.componentInstance.terms;
    expect(terms.status()).toBe('loading');

    always.destroy();
    TestBed.tick();
    expect(terms.status()).toBe('idle');
  });
});

describe('TermsService.hasAcceptedAnotherThan', () => {
  let http: HttpTestingController;
  let service: TermsService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideFakeI18n()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(TermsService);
  });

  afterEach(() => http.verify());

  interface LogEvent {
    versionCode: string;
    eventType: 'ACCEPTED' | 'REVOKED';
    occurredAt: string;
  }

  function ask(current: string, content: LogEvent[]): boolean | undefined {
    let answer: boolean | undefined;
    service.hasAcceptedAnotherThan(current).subscribe(value => (answer = value));
    http
      .expectOne(
        req => req.url === '/api/users/me/terms/history' && req.params.get('size') === '100',
      )
      .flush({ content, page: 0, size: 100, totalElements: content.length, totalPages: 1 });
    return answer;
  }

  const event = (versionCode: string, eventType: LogEvent['eventType']): LogEvent => ({
    versionCode,
    eventType,
    occurredAt: '2026-10-18T00:00:00Z',
  });

  it('is true when it accepted a different version earlier, even if it withdrew it', () => {
    expect(ask('v1.0.1', [event('v1.0.0', 'ACCEPTED'), event('v1.0.0', 'REVOKED')])).toBe(true);
  });

  it('is false when it only ever accepted (and withdrew) the very version it is asked for', () => {
    expect(ask('v1.0.0', [event('v1.0.0', 'ACCEPTED'), event('v1.0.0', 'REVOKED')])).toBe(false);
  });

  it('is false for an account whose log is empty (a first acceptance)', () => {
    expect(ask('v1.0.0', [])).toBe(false);
  });

  it('ignores a withdrawal of another version: only an acceptance counts', () => {
    expect(ask('v1.0.1', [event('v1.0.0', 'REVOKED')])).toBe(false);
  });
});

describe('TermsService.rejectTerms', () => {
  let http: HttpTestingController;
  let service: TermsService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideFakeI18n()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(TermsService);
  });

  afterEach(() => http.verify());

  it('leaves the trace with POST /me/terms/reject', () => {
    let done = false;
    service.rejectTerms().subscribe({ complete: () => (done = true) });

    const req = http.expectOne('/api/users/me/terms/reject');
    expect(req.request.method).toBe('POST');
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(done).toBe(true);
  });
});
