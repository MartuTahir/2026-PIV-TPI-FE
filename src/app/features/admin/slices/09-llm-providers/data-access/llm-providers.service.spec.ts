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

  it('creates credential in snake_case, keeping the secret keys as given, and masks the secret', () => {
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

    // The field names go in snake_case (BE #115) but the keys of secrets are data:
    // the converter is skipped so secrets.apiKey is not renamed to secrets.api_key.
    expect(req.request.body).toEqual({
      provider_key: 'google',
      display_name: 'Google Cloud Gemini',
      configuration: {},
      secrets: { apiKey: rawApiKey },
    });

    // The backend answers in snake_case; the service reads it into the camelCase model.
    req.flush({
      credential_id: 'cred-google-101',
      provider_key: 'google',
      display_name: 'Google Cloud Gemini',
      status: 'ACTIVE',
      created_at: '2026-10-01T20:00:00Z',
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

  it('disables an active credential via DELETE through the case converter', () => {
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
    expect(req.request.context.get(SKIP_CASE_CONVERSION)).toBe(false);
    req.flush(null, { status: 204, statusText: 'No Content' });

    const updated = service.credentials().find(c => c.id === 'cred-1');
    expect(updated?.active).toBe(false);
    expect(updated?.status).toBe('DISABLED');
  });

  it('discovers models for a valid credential and updates selected signals through the case converter', () => {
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
    expect(req.request.context.get(SKIP_CASE_CONVERSION)).toBe(false);
    req.flush(mockModels);

    expect(service.selectedCredentialId()).toBe('cred-openai');
    expect(service.discoveredModels().length).toBe(2);
  });

  it('reads the discovered models from the contract ApiPage shape (items)', () => {
    service.credentials.set([
      {
        id: 'cred-openai',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: true,
        maskedSecret: DEFAULT_MASKED_SECRET,
      },
    ]);

    service.discoverModels('cred-openai').subscribe();

    httpTesting
      .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-openai/discover-models')
      .flush({ items: [{ model_id: 'gpt-4o', name: 'GPT-4o' }] });

    expect(service.discoveredModels().map(model => model.modelId)).toEqual(['gpt-4o']);
  });

  it('keeps the discovered models of each credential for the table', () => {
    service.credentials.set([
      {
        id: 'cred-openai',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: true,
        maskedSecret: DEFAULT_MASKED_SECRET,
      },
    ]);

    service.discoverModels('cred-openai').subscribe();
    httpTesting
      .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-openai/discover-models')
      .flush([{ modelId: 'gpt-4o', name: 'GPT-4o (Omni)', contextWindow: 128000 }]);

    expect(service.modelsByCredential()['cred-openai'].map(m => m.modelId)).toEqual(['gpt-4o']);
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

  it('tests model connectivity on an active credential, sending model_id', () => {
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
    expect(req.request.context.get(SKIP_CASE_CONVERSION)).toBe(false);
    // The converter sends the name TestModelRequestDto reads since the snake_case wire (BE #115).
    expect(req.request.body).toEqual({ model_id: 'gpt-4o' });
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

  describe('connected screen states', () => {
    function activeCredential(id: string): ProviderCredentialSummary {
      return {
        id,
        providerKey: 'openai',
        displayName: `Credential ${id}`,
        active: true,
        maskedSecret: DEFAULT_MASKED_SECRET,
      };
    }

    it('treats a null providers body as an empty list', () => {
      let received: unknown;
      service.loadProviders().subscribe(providers => {
        received = providers;
      });

      httpTesting.expectOne('/api' + LLM_PROVIDERS_ENDPOINT).flush(null);

      expect(received).toEqual([]);
      expect(service.providers()).toEqual([]);
    });

    it('treats a null credentials body as an empty list', () => {
      service.loadCredentials().subscribe();

      httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT).flush(null);

      expect(service.credentials()).toEqual([]);
      expect(service.isLoadingCredentials()).toBe(false);
    });

    it('records the Spanish fallback message when loadProviders fails with an HTTP error', () => {
      service.loadProviders().subscribe({ error: () => undefined });

      httpTesting
        .expectOne('/api' + LLM_PROVIDERS_ENDPOINT)
        .flush({ detail: 'boom' }, { status: 502, statusText: 'Bad Gateway' });

      expect(service.error()).toBe('Error al cargar proveedores.');
    });

    it('records the Spanish fallback message when loadCredentials fails with an HTTP error', () => {
      service.loadCredentials().subscribe({ error: () => undefined });

      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT)
        .flush({ detail: 'boom' }, { status: 503, statusText: 'Service Unavailable' });

      expect(service.error()).toBe('Error al cargar credenciales.');
    });

    it('clears the previous error when a reload starts', () => {
      service.error.set('Error al cargar proveedores.');

      service.loadProviders().subscribe();
      expect(service.error()).toBeNull();

      httpTesting.expectOne('/api' + LLM_PROVIDERS_ENDPOINT).flush([]);
    });

    it('keeps the combined loading flag on until both initial requests finish', () => {
      service.loadProviders().subscribe();
      service.loadCredentials().subscribe();
      expect(service.isLoading()).toBe(true);

      httpTesting.expectOne('/api' + LLM_PROVIDERS_ENDPOINT).flush([]);
      expect(service.isLoading()).toBe(true);

      httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT).flush([]);
      expect(service.isLoading()).toBe(false);
    });

    it('does not keep any providers or credentials in memory before the backend answers', () => {
      expect(service.providers()).toEqual([]);
      expect(service.credentials()).toEqual([]);
      expect(service.discoveredModels()).toEqual([]);
      expect(service.selectedCredentialId()).toBeNull();
    });

    it('trims the credential fields before sending them', () => {
      service
        .createCredential({
          providerKey: '  openai ',
          displayName: '  OpenAI Prod  ',
          apiKey: '  sk-trim-me-123456  ',
        })
        .subscribe();

      const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT);
      expect(req.request.body).toEqual({
        provider_key: 'openai',
        display_name: 'OpenAI Prod',
        configuration: {},
        secrets: { apiKey: 'sk-trim-me-123456' },
      });
      req.flush({ credential_id: 'cred-trim', status: 'ACTIVE' });
    });

    it('sends explicit configuration and secrets instead of building them from the API key', () => {
      service
        .createCredential({
          providerKey: 'azure-openai',
          displayName: 'Azure',
          apiKey: 'sk-azure-123456',
          configuration: { endpoint: 'https://example.openai.azure.com' },
          secrets: { apiKey: 'sk-azure-123456', organization: 'org-1' },
        })
        .subscribe();

      const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT);
      expect(req.request.body).toEqual({
        provider_key: 'azure-openai',
        display_name: 'Azure',
        configuration: { endpoint: 'https://example.openai.azure.com' },
        secrets: { apiKey: 'sk-azure-123456', organization: 'org-1' },
      });
      req.flush({ credential_id: 'cred-azure', status: 'ACTIVE' });
    });

    it('rejects whitespace-only fields without calling the backend', () => {
      const messages: string[] = [];
      const collect = {
        error: (err: Error): void => {
          messages.push(err.message);
        },
      };

      service
        .createCredential({ providerKey: '   ', displayName: 'X', apiKey: 'k' })
        .subscribe(collect);
      service
        .createCredential({ providerKey: 'p', displayName: '  ', apiKey: 'k' })
        .subscribe(collect);
      service
        .createCredential({ providerKey: 'p', displayName: 'X', apiKey: '   ' })
        .subscribe(collect);

      expect(messages).toEqual([
        'El proveedor es obligatorio.',
        'El nombre identificatorio es obligatorio.',
        'La API key es obligatoria.',
      ]);
      httpTesting.expectNone('/api' + LLM_CREDENTIALS_ENDPOINT);
    });

    it('URL-encodes the credential id on every credential endpoint', () => {
      const id = 'cred/with space';
      const encoded = encodeURIComponent(id);
      service.credentials.set([activeCredential(id)]);

      service.discoverModels(id).subscribe();
      httpTesting.expectOne(`/api${LLM_CREDENTIALS_ENDPOINT}/${encoded}/discover-models`).flush([]);

      service.testModel(id, 'gpt-4o').subscribe();
      httpTesting
        .expectOne(`/api${LLM_CREDENTIALS_ENDPOINT}/${encoded}/test-model`)
        .flush({ success: true });

      service.disableCredential(id).subscribe();
      httpTesting
        .expectOne(`/api${LLM_CREDENTIALS_ENDPOINT}/${encoded}`)
        .flush(null, { status: 204, statusText: 'No Content' });
    });

    it('rejects a connectivity test for an unknown credential without calling the backend', () => {
      let errorCaught = '';
      service.testModel('missing-cred', 'gpt-4o').subscribe({
        error: (err: Error): void => {
          errorCaught = err.message;
        },
      });

      expect(errorCaught).toBe('No se encontró la credencial con ID "missing-cred".');
    });

    it('keeps the current selection when a different credential is disabled', () => {
      service.credentials.set([activeCredential('cred-1'), activeCredential('cred-2')]);
      service.selectedCredentialId.set('cred-1');
      service.discoveredModels.set([{ modelId: 'gpt-4o', displayName: 'GPT-4o' }]);

      service.disableCredential('cred-2').subscribe();
      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-2')
        .flush(null, { status: 204, statusText: 'No Content' });

      expect(service.selectedCredentialId()).toBe('cred-1');
      expect(service.discoveredModels().length).toBe(1);
      expect(service.credentials().find(c => c.id === 'cred-1')?.active).toBe(true);
      expect(service.credentials().find(c => c.id === 'cred-2')?.active).toBe(false);
    });

    it('replaces the previously discovered models when discovering for another credential', () => {
      service.credentials.set([activeCredential('cred-1'), activeCredential('cred-2')]);
      service.selectedCredentialId.set('cred-1');
      service.discoveredModels.set([{ modelId: 'gpt-4o', displayName: 'GPT-4o' }]);

      service.discoverModels('cred-2').subscribe();
      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-2/discover-models')
        .flush([{ modelId: 'claude-sonnet', displayName: 'Claude Sonnet' }]);

      expect(service.selectedCredentialId()).toBe('cred-2');
      expect(service.discoveredModels().map(m => m.modelId)).toEqual(['claude-sonnet']);
    });
  });
});
