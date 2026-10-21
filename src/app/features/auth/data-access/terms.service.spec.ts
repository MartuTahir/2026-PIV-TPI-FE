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
