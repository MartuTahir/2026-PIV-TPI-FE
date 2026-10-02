import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService } from '../../../../../../core/http';
import {
  LLM_CREDENTIALS_ENDPOINT,
  LLM_PROVIDERS_ENDPOINT,
  LlmProvidersService,
} from '../../data-access/llm-providers.service';
import { LlmProvidersPageComponent } from './llm-providers-page.component';

describe('LlmProvidersPageComponent', () => {
  let fixture: ComponentFixture<LlmProvidersPageComponent>;
  let component: LlmProvidersPageComponent;
  let service: LlmProvidersService;
  let httpTesting: HttpTestingController;

  const mockProviders = [
    { providerKey: 'openai', displayName: 'OpenAI', status: 'ACTIVE' },
    { providerKey: 'anthropic', displayName: 'Anthropic', status: 'ACTIVE' },
    { providerKey: 'google', displayName: 'Google', status: 'ACTIVE' },
    { providerKey: 'mistral', displayName: 'Mistral', status: 'ACTIVE' },
  ];

  const mockCredentials = [
    {
      credentialId: 'cred-001',
      providerKey: 'openai',
      displayName: 'OpenAI Production',
      status: 'ACTIVE',
      createdAt: '2026-09-20T10:00:00Z',
    },
    {
      credentialId: 'cred-002',
      providerKey: 'anthropic',
      displayName: 'Anthropic Staging',
      status: 'ACTIVE',
      createdAt: '2026-09-22T14:30:00Z',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LlmProvidersPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        HttpGenericService,
        LlmProvidersService,
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LlmProvidersPageComponent);
    component = fixture.componentInstance;
    service = TestBed.inject(LlmProvidersService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function flushInitialRequests(providers = mockProviders, credentials = mockCredentials): void {
    fixture.detectChanges();

    const provReq = httpTesting.expectOne('/api' + LLM_PROVIDERS_ENDPOINT);
    expect(provReq.request.method).toBe('GET');
    provReq.flush(providers);

    const credReq = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT);
    expect(credReq.request.method).toBe('GET');
    credReq.flush(credentials);

    fixture.detectChanges();
  }

  it('renders installed providers in the select dropdown', () => {
    flushInitialRequests();

    const element = fixture.nativeElement as HTMLElement;
    const options = element.querySelectorAll('select option');
    expect(options.length).toBe(4);
    expect(element.textContent).toContain('OpenAI (openai)');
  });

  it('renders existing credentials table', () => {
    flushInitialRequests();

    const element = fixture.nativeElement as HTMLElement;
    const text = element.textContent ?? '';
    expect(text).toContain('OpenAI Production');
    expect(text).toContain('Anthropic Staging');
  });

  it('shows error callout when submitting invalid form', () => {
    flushInitialRequests();

    component.form.setValue({
      providerKey: '',
      displayName: '',
      apiKey: '',
    });

    component.submit();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(component.errorMessage()).not.toBeNull();
    expect(element.textContent).toContain('Por favor complete todos los campos requeridos');
  });

  it('registers a new credential and never leaks plaintext secret to DOM', () => {
    flushInitialRequests();

    const rawSecret = 'sk-super-secret-key-12345678';

    component.form.setValue({
      providerKey: 'google',
      displayName: 'Google Production API',
      apiKey: rawSecret,
    });

    component.submit();
    fixture.detectChanges();

    const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT);
    expect(req.request.method).toBe('POST');
    const requestBody = req.request.body as { secrets: { apiKey: string } };
    expect(requestBody.secrets.apiKey).toBe(rawSecret);

    req.flush({
      credentialId: 'cred-003',
      providerKey: 'google',
      displayName: 'Google Production API',
      status: 'ACTIVE',
      createdAt: '2026-10-01T21:00:00Z',
    });
    fixture.detectChanges();

    // Verify state in service
    const created = service.credentials().find(c => c.displayName === 'Google Production API');
    expect(created).toBeDefined();
    expect(created?.maskedSecret).toBe('sk-****5678');
    expect(component.successMessage()).toContain('Google Production API');

    // STRICT CHECK: Raw secret key must NEVER appear in the rendered DOM text
    const element = fixture.nativeElement as HTMLElement;
    const renderedText = element.textContent ?? '';
    expect(renderedText).not.toContain(rawSecret);
  });

  it('discovers models when triggered for a credential', () => {
    flushInitialRequests();

    const cred = service.credentials()[0];
    component.onDiscoverModels(cred.id);
    fixture.detectChanges();

    const req = httpTesting.expectOne(
      '/api' + LLM_CREDENTIALS_ENDPOINT + '/' + cred.id + '/discover-models',
    );
    expect(req.request.method).toBe('POST');
    req.flush([
      { modelId: 'gpt-4o', name: 'GPT-4o (Omni)', contextWindow: 128000 },
      { modelId: 'gpt-4o-mini', name: 'GPT-4o Mini', contextWindow: 128000 },
    ]);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(component.discoveredModels().length).toBe(2);
    expect(element.textContent).toContain('Modelos Disponibles en el Proveedor');
    expect(element.textContent).toContain('GPT-4o (Omni)');
  });

  it('tests connectivity to a discovered model and displays test results', () => {
    flushInitialRequests();

    const cred = service.credentials()[0];
    component.onDiscoverModels(cred.id);

    const discReq = httpTesting.expectOne(
      '/api' + LLM_CREDENTIALS_ENDPOINT + '/' + cred.id + '/discover-models',
    );
    discReq.flush([{ modelId: 'gpt-4o', name: 'GPT-4o (Omni)', contextWindow: 128000 }]);
    fixture.detectChanges();

    const model = component.discoveredModels()[0];
    component.onTestModel(model);
    fixture.detectChanges();

    const testReq = httpTesting.expectOne(
      '/api' + LLM_CREDENTIALS_ENDPOINT + '/' + cred.id + '/test-model',
    );
    expect(testReq.request.method).toBe('POST');
    expect(testReq.request.body).toEqual({ modelId: 'gpt-4o' });
    testReq.flush({
      modelId: 'gpt-4o',
      success: true,
      latencyMs: 72,
      message: 'OK',
    });
    fixture.detectChanges();

    expect(component.testResult()).not.toBeNull();
    expect(component.testResult()?.status).toBe('OK');
    expect(component.testResult()?.latencyMs).toBe(72);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('ESTADO: OK');
    expect(element.textContent).toContain('72 ms');
  });

  it('disables a credential and shows confirmation banner', () => {
    flushInitialRequests();

    const cred = service.credentials()[0];
    component.onDisableCredential(cred.id);
    fixture.detectChanges();

    const delReq = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/' + cred.id);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();

    expect(component.successMessage()).toContain('Credencial deshabilitada exitosamente');
    const updated = service.credentials().find(c => c.id === cred.id);
    expect(updated?.active).toBe(false);
  });

  it('renders empty state when no credentials are returned', () => {
    flushInitialRequests(mockProviders, []);

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('No hay credenciales configuradas');
  });

  it('handles initial loading error gracefully with retry option', () => {
    fixture.detectChanges();

    const provReq = httpTesting.expectOne('/api' + LLM_PROVIDERS_ENDPOINT);
    provReq.error(new ProgressEvent('Network error'), { status: 500, statusText: 'Server Error' });

    const credReq = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT);
    credReq.flush([]);

    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(component.errorMessage()).not.toBeNull();
    expect(element.textContent).toContain('Reintentar');
  });
});
