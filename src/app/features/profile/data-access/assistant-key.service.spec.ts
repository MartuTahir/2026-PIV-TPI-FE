import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { AssistantKeyService } from './assistant-key.service';

describe('AssistantKeyService', () => {
  let service: AssistantKeyService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(AssistantKeyService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the overview and camelCases it', () => {
    let result: unknown;
    service.load().subscribe(value => (result = value));

    const request = http.expectOne(req => req.url.endsWith('/llm/me/assistant-key'));
    expect(request.request.method).toBe('GET');
    request.flush({
      admitted_providers: [{ provider: 'openai', label: 'OpenAI' }],
      consent_version: 'byok-v1',
      keys: [{ provider: 'openai', masked_key: 'sk-...1234', last_used_at: null }],
    });

    expect(result).toEqual({
      admittedProviders: [{ provider: 'openai', label: 'OpenAI' }],
      consentVersion: 'byok-v1',
      keys: [{ provider: 'openai', maskedKey: 'sk-...1234', lastUsedAt: null }],
    });
  });

  it('puts the key in the body in snake_case, with the consent, and never in the URL', () => {
    service.save('openai', 'sk-secret', 'byok-v1').subscribe();

    const request = http.expectOne(req => req.url.endsWith('/llm/me/assistant-key/openai'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      api_key: 'sk-secret',
      consent_version: 'byok-v1',
      consent_accepted: true,
    });
    expect(request.request.urlWithParams).not.toContain('sk-secret');
    request.flush({});
  });

  it('deletes by provider', () => {
    service.remove('gemini').subscribe();

    const request = http.expectOne(req => req.url.endsWith('/llm/me/assistant-key/gemini'));
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
  });

  it('tests the stored key with an empty body and a typed key with api_key', () => {
    service.test('openai').subscribe();
    const stored = http.expectOne(req => req.url.endsWith('/openai/connection-test'));
    expect(stored.request.body).toEqual({});
    stored.flush({ ok: true, latency_ms: 90 });

    service.test('openai', 'sk-typed').subscribe();
    const typed = http.expectOne(req => req.url.endsWith('/openai/connection-test'));
    expect(typed.request.body).toEqual({ api_key: 'sk-typed' });
    typed.flush({ ok: true, latency_ms: 90 });
  });
});
