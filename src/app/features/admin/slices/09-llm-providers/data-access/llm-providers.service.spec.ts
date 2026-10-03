import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService } from '../../../../../core/http';
import {
  caseConverterInterceptor,
  SKIP_CASE_CONVERSION,
} from '../../../../../core/interceptors/case-converter.interceptor';
import {
  CreateProviderCredentialRequest,
  DEFAULT_MASKED_SECRET,
  ProviderCredentialSummary,
  toProviderCredentialSummary,
} from './llm-provider.models';
import {
  LLM_CREDENTIALS_ENDPOINT,
  LLM_PROVIDERS_ENDPOINT,
  LlmProvidersService,
} from './llm-providers.service';

describe('LlmProvidersService', () => {
  let service: LlmProvidersService;
  let httpTesting: HttpTestingController;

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
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('loads installed providers from backend and updates signal', () => {
    const mockProviders = [
      { providerKey: 'openai', displayName: 'OpenAI', status: 'ACTIVE' },
      { providerKey: 'anthropic', displayName: 'Anthropic Claude', status: 'ACTIVE' },
    ];

    service.loadProviders().subscribe(providers => {
      expect(providers.length).toBe(2);
      expect(providers[0].key).toBe('openai');
      expect(providers[0].name).toBe('OpenAI');
    });

    const req = httpTesting.expectOne('/api' + LLM_PROVIDERS_ENDPOINT);
    expect(req.request.method).toBe('GET');
    req.flush(mockProviders);

    expect(service.providers().length).toBe(2);
    expect(service.isLoadingProviders()).toBe(false);
  });

  it('clears loading state and records error when loadProviders fails with 500', () => {
    service.loadProviders().subscribe({
      error: () => {
        // Expected error handling
      },
    });

    expect(service.isLoadingProviders()).toBe(true);

    const req = httpTesting.expectOne('/api' + LLM_PROVIDERS_ENDPOINT);
    req.flush({ message: 'Internal Server Error' }, { status: 500, statusText: 'Server Error' });

    expect(service.isLoadingProviders()).toBe(false);
    expect(service.error()).not.toBeNull();
  });

  it('loads configured credentials from backend and updates signal', () => {
    const mockCredentials = [
      {
        credentialId: 'cred-1',
        providerKey: 'openai',
        displayName: 'OpenAI Prod',
        status: 'ACTIVE',
        createdAt: '2026-09-20T10:00:00Z',
      },
    ];

    service.loadCredentials().subscribe(creds => {
      expect(creds.length).toBe(1);
      expect(creds[0].id).toBe('cred-1');
      expect(creds[0].active).toBe(true);
      expect(creds[0].maskedSecret).toBe(DEFAULT_MASKED_SECRET);
    });

    const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT);
    expect(req.request.method).toBe('GET');
    req.flush(mockCredentials);

    expect(service.credentials().length).toBe(1);
    expect(service.isLoadingCredentials()).toBe(false);
  });

  it('clears loading state and records error when loadCredentials fails with 500', () => {
    service.loadCredentials().subscribe({
      error: () => {
        // Expected error handling
      },
    });

    expect(service.isLoadingCredentials()).toBe(true);

    const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT);
    req.flush({ message: 'Internal Server Error' }, { status: 500, statusText: 'Server Error' });

    expect(service.isLoadingCredentials()).toBe(false);
    expect(service.error()).not.toBeNull();
  });

  it('creates credential and masks the secret key without retaining plaintext, bypassing case conversion', () => {
    const rawApiKey = 'sk-proj-abc123xyz987654321';
    const request: CreateProviderCredentialRequest = {
      providerKey: 'google',
      displayName: 'Google Cloud Gemini',
      apiKey: rawApiKey,
    };

    let createdResult: ProviderCredentialSummary | undefined;
    service.createCredential(request).subscribe(created => {
      createdResult = created;
    });

    const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT);
    expect(req.request.method).toBe('POST');
    expect(req.request.context.get(SKIP_CASE_CONVERSION)).toBe(true);

    // Bypassing case conversion ensures nested secrets.apiKey is not transformed to secrets.api_key
    expect(req.request.body).toEqual({
      providerKey: 'google',
      displayName: 'Google Cloud Gemini',
      configuration: {},
      secrets: { apiKey: rawApiKey },
    });

    req.flush({
      credentialId: 'cred-google-101',
      providerKey: 'google',
      displayName: 'Google Cloud Gemini',
      status: 'ACTIVE',
      createdAt: '2026-10-01T20:00:00Z',
    });

    expect(createdResult).toBeDefined();
    expect(createdResult?.id).toBe('cred-google-101');
    expect(createdResult?.providerKey).toBe('google');
    expect(createdResult?.displayName).toBe('Google Cloud Gemini');
    expect(createdResult?.active).toBe(true);
    expect(createdResult?.maskedSecret).toBe(DEFAULT_MASKED_SECRET);
    expect((createdResult as unknown as Record<string, unknown>)['apiKey']).toBeUndefined();

    // Verify stored credential in signals
    const stored = service.credentials().find(c => c.id === 'cred-google-101');
    expect(stored).toBeDefined();
    expect(stored?.maskedSecret).toBe(DEFAULT_MASKED_SECRET);
    expect(stored?.maskedSecret).not.toContain(rawApiKey);
  });

  it('throws when creating credential with missing required fields in Spanish', () => {
    let errorCaught = '';

    service.createCredential({ providerKey: '', displayName: 'Test', apiKey: 'sk-123' }).subscribe({
      error: (err: Error): void => {
        errorCaught = err.message;
      },
    });
    expect(errorCaught).toBe('El proveedor es obligatorio.');

    service
      .createCredential({ providerKey: 'openai', displayName: '', apiKey: 'sk-123' })
      .subscribe({
        error: (err: Error): void => {
          errorCaught = err.message;
        },
      });
    expect(errorCaught).toBe('El nombre identificatorio es obligatorio.');

    service.createCredential({ providerKey: 'openai', displayName: 'Test', apiKey: '' }).subscribe({
      error: (err: Error): void => {
        errorCaught = err.message;
      },
    });
    expect(errorCaught).toBe('La API key es obligatoria.');
  });

  it('disables an active credential via DELETE with SKIP_CASE_CONVERSION', () => {
    service.credentials.set([
      {
        id: 'cred-1',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: true,
        maskedSecret: DEFAULT_MASKED_SECRET,
      },
    ]);

    service.disableCredential('cred-1').subscribe();

    const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-1');
    expect(req.request.method).toBe('DELETE');
    expect(req.request.context.get(SKIP_CASE_CONVERSION)).toBe(true);
    req.flush(null, { status: 204, statusText: 'No Content' });

    const updated = service.credentials().find(c => c.id === 'cred-1');
    expect(updated?.active).toBe(false);
    expect(updated?.status).toBe('DISABLED');
  });

  it('discovers models for a valid credential and updates selected signals with SKIP_CASE_CONVERSION', () => {
    service.credentials.set([
      {
        id: 'cred-openai',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: true,
        maskedSecret: DEFAULT_MASKED_SECRET,
      },
    ]);

    const mockModels = [
      { modelId: 'gpt-4o', name: 'GPT-4o (Omni)', contextWindow: 128000 },
      { modelId: 'gpt-4o-mini', name: 'GPT-4o Mini', contextWindow: 128000 },
    ];

    service.discoverModels('cred-openai').subscribe(models => {
      expect(models.length).toBe(2);
      expect(models[0].modelId).toBe('gpt-4o');
      expect(models[0].displayName).toBe('GPT-4o (Omni)');
    });

    const req = httpTesting.expectOne(
      '/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-openai/discover-models',
    );
    expect(req.request.method).toBe('POST');
    expect(req.request.context.get(SKIP_CASE_CONVERSION)).toBe(true);
    req.flush(mockModels);

    expect(service.selectedCredentialId()).toBe('cred-openai');
    expect(service.discoveredModels().length).toBe(2);
  });

  it('throws error when discovering models for non-existent credential in Spanish', () => {
    let errorCaught = '';
    service.discoverModels('non-existent-id').subscribe({
      error: (err: Error): void => {
        errorCaught = err.message;
      },
    });

    expect(errorCaught).toBe('No se encontró la credencial con ID "non-existent-id".');
  });

  it('tests model connectivity successfully on an active credential with SKIP_CASE_CONVERSION', () => {
    service.credentials.set([
      {
        id: 'cred-active',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: true,
        maskedSecret: DEFAULT_MASKED_SECRET,
      },
    ]);

    service.testModel('cred-active', 'gpt-4o').subscribe(response => {
      expect(response.modelId).toBe('gpt-4o');
      expect(response.status).toBe('OK');
      expect(response.latencyMs).toBe(65);
    });

    const req = httpTesting.expectOne(
      '/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-active/test-model',
    );
    expect(req.request.method).toBe('POST');
    expect(req.request.context.get(SKIP_CASE_CONVERSION)).toBe(true);
    // Bypassing case conversion ensures modelId is not transformed to model_id
    expect(req.request.body).toEqual({ modelId: 'gpt-4o' });
    req.flush({ modelId: 'gpt-4o', success: true, latencyMs: 65, message: 'Connected' });
  });

  it('throws error when testing model connectivity on a disabled credential in Spanish', () => {
    service.credentials.set([
      {
        id: 'cred-disabled',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: false,
        maskedSecret: DEFAULT_MASKED_SECRET,
      },
    ]);

    let errorCaught = '';
    service.testModel('cred-disabled', 'gpt-4o').subscribe({
      error: (err: Error): void => {
        errorCaught = err.message;
      },
    });

    expect(errorCaught).toBe('No se puede probar la conectividad de una credencial deshabilitada.');
  });

  it('handles HTTP error on createCredential without mutating credentials signal', () => {
    let errorCaught: unknown;
    service
      .createCredential({
        providerKey: 'google',
        displayName: 'Google Test',
        apiKey: 'sk-abcdef123456',
      })
      .subscribe({
        error: err => {
          errorCaught = err;
        },
      });

    const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT);
    req.flush({ message: 'Invalid key' }, { status: 400, statusText: 'Bad Request' });

    expect(errorCaught).toBeDefined();
    expect(service.credentials().length).toBe(0);
  });

  it('handles HTTP error on disableCredential and leaves credential active', () => {
    service.credentials.set([
      {
        id: 'cred-1',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: true,
        maskedSecret: DEFAULT_MASKED_SECRET,
      },
    ]);

    let errorCaught: unknown;
    service.disableCredential('cred-1').subscribe({
      error: err => {
        errorCaught = err;
      },
    });

    const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-1');
    req.flush({ message: 'Server error' }, { status: 500, statusText: 'Server Error' });

    expect(errorCaught).toBeDefined();
    const cred = service.credentials().find(c => c.id === 'cred-1');
    expect(cred?.active).toBe(true);
  });

  it('clears selectedCredentialId and discoveredModels when the currently selected credential is disabled', () => {
    service.credentials.set([
      {
        id: 'cred-1',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: true,
        maskedSecret: DEFAULT_MASKED_SECRET,
      },
    ]);
    service.selectedCredentialId.set('cred-1');
    service.discoveredModels.set([
      { modelId: 'gpt-4o', displayName: 'GPT-4o', contextWindow: 128000 },
    ]);

    service.disableCredential('cred-1').subscribe();

    const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-1');
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(service.selectedCredentialId()).toBeNull();
    expect(service.discoveredModels().length).toBe(0);
  });

  it('handles HTTP error on discoverModels without setting models', () => {
    service.credentials.set([
      {
        id: 'cred-openai',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: true,
        maskedSecret: DEFAULT_MASKED_SECRET,
      },
    ]);

    let errorCaught: unknown;
    service.discoverModels('cred-openai').subscribe({
      error: err => {
        errorCaught = err;
      },
    });

    const req = httpTesting.expectOne(
      '/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-openai/discover-models',
    );
    req.flush({ message: 'Downstream timeout' }, { status: 504, statusText: 'Gateway Timeout' });

    expect(errorCaught).toBeDefined();
    expect(service.discoveredModels().length).toBe(0);
  });

  it('handles HTTP error on testModel and propagates error', () => {
    service.credentials.set([
      {
        id: 'cred-active',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: true,
        maskedSecret: DEFAULT_MASKED_SECRET,
      },
    ]);

    let errorCaught: unknown;
    service.testModel('cred-active', 'gpt-4o').subscribe({
      error: err => {
        errorCaught = err;
      },
    });

    const req = httpTesting.expectOne(
      '/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-active/test-model',
    );
    req.flush(
      { message: 'Provider unavailable' },
      { status: 503, statusText: 'Service Unavailable' },
    );

    expect(errorCaught).toBeDefined();
  });

  it('defaults maskedSecret to DEFAULT_MASKED_SECRET without plaintext derivation', () => {
    const summary = toProviderCredentialSummary({
      id: 'cred-test',
      providerKey: 'anthropic',
      displayName: 'Test',
    });
    expect(summary.maskedSecret).toBe(DEFAULT_MASKED_SECRET);
    expect(DEFAULT_MASKED_SECRET).toBe('••••••••');
  });
});
