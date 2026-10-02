import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService } from '../../../../../core/http';
import {
  CreateProviderCredentialRequest,
  maskApiKey,
  ProviderCredentialSummary,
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
        provideHttpClient(),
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
      expect(creds[0].maskedSecret).toBe('sk-****');
    });

    const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT);
    expect(req.request.method).toBe('GET');
    req.flush(mockCredentials);

    expect(service.credentials().length).toBe(1);
    expect(service.isLoadingCredentials()).toBe(false);
  });

  it('creates credential and masks the secret key without retaining plaintext', () => {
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
    expect(createdResult?.maskedSecret).toBe('sk-****4321');
    expect((createdResult as unknown as Record<string, unknown>)['apiKey']).toBeUndefined();

    // Verify stored credential in signals
    const stored = service.credentials().find(c => c.id === 'cred-google-101');
    expect(stored).toBeDefined();
    expect(stored?.maskedSecret).not.toContain(rawApiKey);
  });

  it('throws when creating credential with missing required fields', () => {
    let errorCaught = '';

    service.createCredential({ providerKey: '', displayName: 'Test', apiKey: 'sk-123' }).subscribe({
      error: (err: Error): void => {
        errorCaught = err.message;
      },
    });
    expect(errorCaught).toBe('Provider selection is required.');

    service
      .createCredential({ providerKey: 'openai', displayName: '', apiKey: 'sk-123' })
      .subscribe({
        error: (err: Error): void => {
          errorCaught = err.message;
        },
      });
    expect(errorCaught).toBe('Display name is required.');

    service.createCredential({ providerKey: 'openai', displayName: 'Test', apiKey: '' }).subscribe({
      error: (err: Error): void => {
        errorCaught = err.message;
      },
    });
    expect(errorCaught).toBe('API key secret is required.');
  });

  it('disables an active credential via DELETE', () => {
    // Populate credentials signal
    service.credentials.set([
      {
        id: 'cred-1',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: true,
        maskedSecret: 'sk-****9999',
      },
    ]);

    service.disableCredential('cred-1').subscribe();

    const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });

    const updated = service.credentials().find(c => c.id === 'cred-1');
    expect(updated?.active).toBe(false);
    expect(updated?.status).toBe('DISABLED');
  });

  it('discovers models for a valid credential and updates selected signals', () => {
    service.credentials.set([
      {
        id: 'cred-openai',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: true,
        maskedSecret: 'sk-****9999',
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
    req.flush(mockModels);

    expect(service.selectedCredentialId()).toBe('cred-openai');
    expect(service.discoveredModels().length).toBe(2);
  });

  it('throws error when discovering models for non-existent credential', () => {
    let errorCaught = '';
    service.discoverModels('non-existent-id').subscribe({
      error: (err: Error): void => {
        errorCaught = err.message;
      },
    });

    expect(errorCaught).toBe('Credential with id "non-existent-id" was not found.');
  });

  it('tests model connectivity successfully on an active credential', () => {
    service.credentials.set([
      {
        id: 'cred-active',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: true,
        maskedSecret: 'sk-****9999',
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
    expect(req.request.body).toEqual({ modelId: 'gpt-4o' });
    req.flush({ modelId: 'gpt-4o', success: true, latencyMs: 65, message: 'Connected' });
  });

  it('throws error when testing model connectivity on a disabled credential', () => {
    service.credentials.set([
      {
        id: 'cred-disabled',
        providerKey: 'openai',
        displayName: 'OpenAI Test',
        active: false,
        maskedSecret: 'sk-****9999',
      },
    ]);

    let errorCaught = '';
    service.testModel('cred-disabled', 'gpt-4o').subscribe({
      error: (err: Error): void => {
        errorCaught = err.message;
      },
    });

    expect(errorCaught).toBe('Cannot test connectivity using a disabled credential.');
  });

  it('handles short keys properly in masking', () => {
    expect(maskApiKey('')).toBe('sk-****');
    expect(maskApiKey('abc')).toBe('sk-****');
    expect(maskApiKey('12345678')).toBe('sk-****');
    expect(maskApiKey('sk-ant-api03-abcdef1234')).toBe('sk-****1234');
  });
});
