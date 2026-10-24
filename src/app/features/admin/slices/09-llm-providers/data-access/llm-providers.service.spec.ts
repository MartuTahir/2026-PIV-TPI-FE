import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';

import { GLOBAL_SCOPE, MINE_SCOPE, LlmScope, ProviderCard } from './llm-provider.models';
import { LlmProvidersService } from './llm-providers.service';

const COURSE: LlmScope = { kind: 'course', courseId: 'c 1' };

const CARD_WIRE = {
  id: 'p1',
  provider_key: 'openai-compatible',
  display_name: 'Groq',
  configuration: { baseUrl: 'https://api.groq.com/openai/v1' },
  mask: 'gsk_••••a91F',
  state: 'ACTIVE',
  created_at: '2026-08-11T12:00:00Z',
  rotated_at: null,
  models: [{ id: 'd1', model_id: 'llama-3.3-70b-versatile', kind: 'chat' }],
  usage: [
    {
      function: 'TUTOR',
      role: 'principal',
      deployment_id: 'd1',
      model_id: 'llama',
      course_cohort_id: null,
    },
  ],
};

describe('LlmProvidersService', () => {
  let service: LlmProvidersService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        HttpGenericService,
        LlmProvidersService,
      ],
    });
    service = TestBed.inject(LlmProvidersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('basePath_separatesThePlatformFromEachCourse', () => {
    expect(LlmProvidersService.basePath(GLOBAL_SCOPE)).toBe('/llm/admin');
    expect(LlmProvidersService.basePath(COURSE)).toBe('/llm/courses/c%201');
    // "Mis claves": the teacher's own keys, usable in every course they teach.
    expect(LlmProvidersService.basePath(MINE_SCOPE)).toBe('/llm/me');
  });

  it('cardsResource_readsTheItemsOfTheScopeAndCamelCasesThem', async () => {
    const scope = signal<LlmScope | undefined>(GLOBAL_SCOPE);
    const cards = TestBed.runInInjectionContext(() => service.cardsResource(scope));
    TestBed.tick();

    http.expectOne('/api/llm/admin/provider-credentials').flush({ items: [CARD_WIRE] });
    await TestBed.inject(ApplicationRef).whenStable();

    const card: ProviderCard = cards.value()[0];
    expect(card.displayName).toBe('Groq');
    expect(card.configuration['baseUrl']).toBe('https://api.groq.com/openai/v1');
    expect(card.models[0].modelId).toBe('llama-3.3-70b-versatile');
    expect(card.usage[0].courseCohortId).toBeNull();

    scope.set(COURSE);
    TestBed.tick();
    http.expectOne('/api/llm/courses/c%201/provider-credentials').flush({ items: [] });
  });

  it('cardsResource_hidesRemovedProviders', async () => {
    const cards = TestBed.runInInjectionContext(() => service.cardsResource(() => GLOBAL_SCOPE));
    TestBed.tick();

    http
      .expectOne('/api/llm/admin/provider-credentials')
      .flush({ items: [CARD_WIRE, { ...CARD_WIRE, id: 'gone', state: 'DISABLED' }] });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(cards.value().map(card => card.id)).toEqual([CARD_WIRE.id]);
  });

  it('cardsResource_waitsWhileThereIsNoScopeYet', () => {
    TestBed.runInInjectionContext(() => service.cardsResource(() => undefined));
    TestBed.tick();

    http.expectNone(() => true);
  });

  it('protocolsAndStatus_followTheScope', async () => {
    const protocols = TestBed.runInInjectionContext(() =>
      service.protocolsResource(() => GLOBAL_SCOPE),
    );
    const status = TestBed.runInInjectionContext(() => service.statusResource(() => GLOBAL_SCOPE));
    const courseProtocols = TestBed.runInInjectionContext(() =>
      service.protocolsResource(() => COURSE),
    );
    const courseStatus = TestBed.runInInjectionContext(() => service.statusResource(() => COURSE));
    TestBed.tick();

    http.expectOne('/api/llm/admin/providers').flush({
      items: [
        {
          key: 'anthropic',
          display_name: 'Anthropic',
          credential_fields: [{ key: 'apiKey', secret: true }],
        },
      ],
    });
    http.expectOne('/api/llm/admin/secret-store/status').flush({ store: 'VAULT', reachable: true });
    http.expectOne('/api/llm/courses/c%201/providers').flush({ items: [] });
    http
      .expectOne('/api/llm/courses/c%201/secret-store/status')
      .flush({ store: 'VAULT', reachable: false });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(protocols.value()[0].credentialFields[0].key).toBe('apiKey');
    expect(status.value()?.reachable).toBe(true);
    expect(courseProtocols.value()).toEqual([]);
    expect(courseStatus.value()?.reachable).toBe(false);
  });

  it('create_keepsTheMapKeysAndReadsTheCardBack', () => {
    let created: ProviderCard | undefined;

    service
      .create(COURSE, {
        providerKey: 'gemini',
        displayName: 'Gemini del curso',
        configuration: {},
        secrets: { apiKey: 'AIza-ejemplo' },
      })
      .subscribe(card => (created = card));

    const req = http.expectOne('/api/llm/courses/c%201/provider-credentials');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      provider_key: 'gemini',
      display_name: 'Gemini del curso',
      configuration: {},
      secrets: { apiKey: 'AIza-ejemplo' },
    });
    req.flush(CARD_WIRE);
    expect(created?.providerKey).toBe('openai-compatible');
    expect(created?.rotatedAt).toBeNull();
  });

  it('testNew_sendsTheKeyWithoutTheName', () => {
    let latency = -1;

    service
      .testNew(GLOBAL_SCOPE, {
        providerKey: 'openai-compatible',
        configuration: { baseUrl: 'https://x/v1' },
        secrets: { apiKey: 'k' },
      })
      .subscribe(test => (latency = test.latencyMs));

    const req = http.expectOne('/api/llm/admin/provider-credentials/connection-test');
    expect(req.request.body).toEqual({
      provider_key: 'openai-compatible',
      configuration: { baseUrl: 'https://x/v1' },
      secrets: { apiKey: 'k' },
    });
    req.flush({ latency_ms: 321, models: [{ model_id: 'm', display_name: 'M', kind: 'chat' }] });
    expect(latency).toBe(321);
  });

  it('connectionTests_bringRecommendedForCamelCased', () => {
    const wire = {
      latency_ms: 320,
      models: [
        {
          model_id: 'openai/gpt-oss-120b',
          display_name: 'GPT-OSS',
          kind: 'chat',
          recommended_for: ['tutor', 'generator'],
        },
        { model_id: 'z-ai/glm-4.5', display_name: 'GLM', kind: 'chat' },
      ],
    };
    const fresh: unknown[] = [];
    const stored: unknown[] = [];

    service
      .testNew(GLOBAL_SCOPE, { providerKey: 'openai-compatible', configuration: {}, secrets: {} })
      .subscribe(test => fresh.push(...test.models.map(model => model.recommendedFor)));
    http.expectOne('/api/llm/admin/provider-credentials/connection-test').flush(wire);
    service
      .testExisting(GLOBAL_SCOPE, 'p1')
      .subscribe(test => stored.push(...test.models.map(model => model.recommendedFor)));
    http.expectOne('/api/llm/admin/provider-credentials/p1/connection-test').flush(wire);

    expect(fresh).toEqual([['tutor', 'generator'], undefined]);
    expect(stored).toEqual([['tutor', 'generator'], undefined]);
  });

  it('maintenanceCallsHitTheScopedRoutes', () => {
    service.testExisting(GLOBAL_SCOPE, 'p1').subscribe();
    http
      .expectOne(
        r =>
          r.method === 'POST' && r.url === '/api/llm/admin/provider-credentials/p1/connection-test',
      )
      .flush({ latency_ms: 1, models: [] });

    service.update(GLOBAL_SCOPE, 'p1', { displayName: 'Otro' }).subscribe();
    const patch = http.expectOne(r => r.method === 'PATCH');
    expect(patch.request.body).toEqual({ display_name: 'Otro', configuration: undefined });
    patch.flush(CARD_WIRE);

    service.rotate(COURSE, 'p1', { apiKey: 'nueva' }).subscribe();
    const put = http.expectOne('/api/llm/courses/c%201/provider-credentials/p1/secret');
    expect(put.request.body).toEqual({ secrets: { apiKey: 'nueva' } });
    put.flush(CARD_WIRE);

    service.remove(GLOBAL_SCOPE, 'p1').subscribe();
    http
      .expectOne(r => r.method === 'DELETE' && r.url === '/api/llm/admin/provider-credentials/p1')
      .flush(null);

    service.registerModel(GLOBAL_SCOPE, 'p1', 'gpt-4.1-mini').subscribe();
    const register = http.expectOne('/api/llm/admin/provider-credentials/p1/models');
    expect(register.request.body).toEqual({ model_id: 'gpt-4.1-mini' });
    register.flush({ id: 'd2', model_id: 'gpt-4.1-mini', kind: 'chat' });

    service.removeModel(COURSE, 'd2').subscribe();
    http.expectOne('/api/llm/courses/c%201/model-deployments/d2').flush(null);
  });

  it('errorsKeepTheProblemBodyForTheScreen', () => {
    let failure: unknown;

    service.remove(GLOBAL_SCOPE, 'p1').subscribe({ error: (e: unknown) => (failure = e) });
    http
      .expectOne('/api/llm/admin/provider-credentials/p1')
      .flush(
        { error: 'credential_in_use', usages: ['TUTOR · principal · llama'] },
        { status: 409, statusText: 'Conflict' },
      );

    expect(failure).toBeInstanceOf(HttpErrorResponse);
  });
});
