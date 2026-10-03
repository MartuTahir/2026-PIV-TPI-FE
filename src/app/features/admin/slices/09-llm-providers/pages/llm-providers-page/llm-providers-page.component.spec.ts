import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService } from '../../../../../../core/http';
import { DEFAULT_MASKED_SECRET } from '../../data-access/llm-provider.models';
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

  it('renders installed providers in the select dropdown and initializes selection', () => {
    flushInitialRequests();

    const element = fixture.nativeElement as HTMLElement;
    const options = element.querySelectorAll('select option');
    expect(options.length).toBe(4);
    expect(element.textContent).toContain('OpenAI (openai)');
    expect(component.form.value.providerKey).toBe('openai');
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

  it('registers a new credential, resets apiKey control, and never leaks plaintext secret to DOM', () => {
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
    expect(created?.maskedSecret).toBe(DEFAULT_MASKED_SECRET);
    expect(component.successMessage()).toContain('Google Production API');

    // Control apiKey must be cleared after creation
    expect(component.form.value.apiKey).toBe('');

    // STRICT CHECK: Raw secret key must NEVER appear in the rendered DOM text
    const element = fixture.nativeElement as HTMLElement;
    const renderedText = element.textContent ?? '';
    expect(renderedText).not.toContain(rawSecret);
  });

  it('clears apiKey control when credential registration fails', () => {
    flushInitialRequests();

    component.form.setValue({
      providerKey: 'google',
      displayName: 'Google Production API',
      apiKey: 'sk-invalid-secret-key-1234',
    });

    component.submit();
    fixture.detectChanges();

    const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT);
    req.flush({ detail: 'Credencial inválida' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(component.errorMessage()).toContain('Credencial inválida');
    expect(component.form.value.apiKey).toBe('');
  });

  it('discovers models and displays friendly credential name on badge', () => {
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

    // Badge shows displayName instead of raw UUID
    expect(component.selectedCredentialName()).toBe('OpenAI Production');
    expect(element.textContent).toContain('Credencial: OpenAI Production');
  });

  it('tests connectivity successfully and tracks testingModelId', () => {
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
    expect(component.testingModelId()).toBe('gpt-4o');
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

    expect(component.testingModelId()).toBeNull();
    expect(component.testResult()).not.toBeNull();
    expect(component.testResult()?.status).toBe('OK');
    expect(component.testResult()?.latencyMs).toBe(72);
    expect(component.successMessage()).toContain('Conexión exitosa');
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('ESTADO: OK');
    expect(element.textContent).toContain('72 ms');
  });

  it('handles failed model connectivity test and sets errorMessage without false success', () => {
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
    testReq.flush({
      modelId: 'gpt-4o',
      success: false,
      status: 'ERROR',
      latencyMs: 1500,
      message: 'Connection timed out',
    });
    fixture.detectChanges();

    expect(component.testingModelId()).toBeNull();
    expect(component.testResult()?.success).toBe(false);
    expect(component.errorMessage()).toContain('Connection timed out');
    expect(component.successMessage()).toBeNull();
    const element = fixture.nativeElement as HTMLElement;
    const resultBox = element.querySelector('.test-result-box');
    expect(resultBox?.classList.contains('test-result-error')).toBe(true);
  });

  it('prevents reentrant submit when isSubmitting is already true', () => {
    flushInitialRequests();

    component.form.setValue({
      providerKey: 'google',
      displayName: 'Google Test',
      apiKey: 'sk-abcdef123456',
    });

    component.isSubmitting.set(true);
    component.submit();
    fixture.detectChanges();

    httpTesting.expectNone('/api' + LLM_CREDENTIALS_ENDPOINT);
  });

  it('disables all model test buttons while any model connectivity test is in flight', () => {
    flushInitialRequests();

    const cred = service.credentials()[0];
    component.onDiscoverModels(cred.id);

    const discReq = httpTesting.expectOne(
      '/api' + LLM_CREDENTIALS_ENDPOINT + '/' + cred.id + '/discover-models',
    );
    discReq.flush([
      { modelId: 'gpt-4o', name: 'GPT-4o', contextWindow: 128000 },
      { modelId: 'gpt-4o-mini', name: 'GPT-4o Mini', contextWindow: 128000 },
    ]);
    fixture.detectChanges();

    component.testingModelId.set('gpt-4o');
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const buttons = Array.from(
      element.querySelectorAll<HTMLButtonElement>('.model-actions generic-button button'),
    );
    expect(buttons.length).toBe(2);
    // Both buttons should be disabled while one test is running
    expect(buttons[0].disabled).toBe(true);
    expect(buttons[1].disabled).toBe(true);
  });

  it('clears discoveredModels and selectedCredentialId when disabling the currently selected credential', () => {
    flushInitialRequests();

    const cred = service.credentials()[0];
    component.onDiscoverModels(cred.id);

    const discReq = httpTesting.expectOne(
      '/api' + LLM_CREDENTIALS_ENDPOINT + '/' + cred.id + '/discover-models',
    );
    discReq.flush([{ modelId: 'gpt-4o', name: 'GPT-4o', contextWindow: 128000 }]);
    fixture.detectChanges();

    expect(component.selectedCredentialId()).toBe(cred.id);
    expect(component.discoveredModels().length).toBe(1);

    component.onInitiateDisable(cred.id);
    component.confirmDisable();
    fixture.detectChanges();

    const delReq = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/' + cred.id);
    delReq.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();

    expect(service.selectedCredentialId()).toBeNull();
    expect(component.discoveredModels().length).toBe(0);
    expect(component.testResult()).toBeNull();
  });

  it('opens confirmation modal and only disables credential upon user confirmation', () => {
    flushInitialRequests();

    const cred = service.credentials()[0];
    component.onInitiateDisable(cred.id);
    fixture.detectChanges();

    expect(component.pendingDisableCredential()).toEqual(cred);

    // Confirm disable
    component.confirmDisable();
    fixture.detectChanges();

    const delReq = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/' + cred.id);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();

    expect(component.pendingDisableCredential()).toBeNull();
    expect(component.successMessage()).toContain('deshabilitada exitosamente');
    const updated = service.credentials().find(c => c.id === cred.id);
    expect(updated?.active).toBe(false);
  });

  it('cancels credential disabling when cancel is clicked in modal', () => {
    flushInitialRequests();

    const cred = service.credentials()[0];
    component.onInitiateDisable(cred.id);
    fixture.detectChanges();

    expect(component.pendingDisableCredential()).toEqual(cred);

    component.cancelDisable();
    fixture.detectChanges();

    expect(component.pendingDisableCredential()).toBeNull();
    httpTesting.expectNone('/api' + LLM_CREDENTIALS_ENDPOINT + '/' + cred.id);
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
    expect(component.hasLoadError()).toBe(true);
    expect(component.errorMessage()).not.toBeNull();
    expect(element.textContent).toContain('Reintentar');
  });
});
