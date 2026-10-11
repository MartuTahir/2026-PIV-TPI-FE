import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../../../core/http';
import { ApiError } from '../../../../../../core/models/problem-details.model';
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
    expect(element.textContent).toContain('OpenAI');
    expect(component.form.providerKey().value()).toBe('openai');
  });

  it('displays warning callout and disables credential registration when providers list is empty', () => {
    flushInitialRequests([], mockCredentials);

    const element = fixture.nativeElement as HTMLElement;
    expect(component.hasNoProviders()).toBe(true);
    expect(component.isSaveDisabled()).toBe(true);
    expect(element.textContent).toContain('Sin proveedores disponibles');
    expect(element.textContent).toContain('No es posible registrar nuevas credenciales');

    const submitBtn = element.querySelector<HTMLButtonElement>('form button[type="submit"]');
    expect(submitBtn?.disabled).toBe(true);
    // The schema disables the provider field, and formField carries it to the select
    expect(component.form.providerKey().disabled()).toBe(true);
    expect(element.querySelector<HTMLSelectElement>('generic-select select')?.disabled).toBe(true);
  });

  it('prevents credential submission and does not call backend when providers list is empty', () => {
    // GIVEN no providers: the disabled provider leaves an otherwise valid form
    flushInitialRequests([], mockCredentials);
    component.form().value.set({
      providerKey: '',
      displayName: 'Test Credential',
      apiKey: 'sk-12345678',
    });

    // WHEN
    component.submit();
    fixture.detectChanges();

    // THEN the guard stops it before the validation banner and the POST
    httpTesting.expectNone('/api' + LLM_CREDENTIALS_ENDPOINT);
    expect(component.errorMessage()).toBeNull();
  });

  it('displays warning callout and disables credential registration when providers list is empty', () => {
    // GIVEN no providers returned
    flushInitialRequests([], mockCredentials);

    // THEN the warning callout is shown and form controls are disabled
    const element = fixture.nativeElement as HTMLElement;
    expect(component.hasNoProviders()).toBe(true);
    expect(component.isSaveDisabled()).toBe(true);
    expect(element.textContent).toContain('Sin proveedores disponibles');
    expect(element.textContent).toContain('No es posible registrar nuevas credenciales');

    const select = element.querySelector<HTMLSelectElement>('generic-select select');
    expect(select?.disabled).toBe(true);

    const inputs = element.querySelectorAll<HTMLInputElement>('generic-input input');
    inputs.forEach(input => expect(input.disabled).toBe(true));

    const submitBtn = element.querySelector<HTMLButtonElement>('form button[type="submit"]');
    expect(submitBtn?.disabled).toBe(true);
  });

  it('prevents credential submission and does not call backend when providers list is empty', () => {
    // GIVEN no providers and an otherwise valid form
    flushInitialRequests([], mockCredentials);
    component.form().value.set({
      providerKey: 'openai',
      displayName: 'Test Credential',
      apiKey: 'sk-12345678',
    });

    // WHEN
    component.submit();
    fixture.detectChanges();

    // THEN the guard stops it before the validation banner and the POST
    httpTesting.expectNone('/api' + LLM_CREDENTIALS_ENDPOINT);
    expect(component.errorMessage()).toBeNull();
  });

  it('does not display warning callout when providers fail to load with an error', () => {
    // GIVEN a load error on providers
    fixture.detectChanges();
    httpTesting
      .expectOne('/api' + LLM_PROVIDERS_ENDPOINT)
      .error(new ProgressEvent('Network error'));
    httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT).flush(mockCredentials);
    fixture.detectChanges();

    // THEN the load error banner is shown instead of the empty providers callout
    const element = fixture.nativeElement as HTMLElement;
    expect(component.hasNoProviders()).toBe(false);
    expect(component.hasLoadError()).toBe(true);
    expect(element.textContent).not.toContain('Sin proveedores disponibles');
    expect(element.textContent).toContain('Reintentar');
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

    component.form().value.set({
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

    component.form().value.set({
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
    expect(component.form.apiKey().value()).toBe('');

    // STRICT CHECK: Raw secret key must NEVER appear in the rendered DOM text
    const element = fixture.nativeElement as HTMLElement;
    const renderedText = element.textContent ?? '';
    expect(renderedText).not.toContain(rawSecret);

    // A password input keeps its value out of textContent, so check the field and the state too
    expect(
      element.querySelector<HTMLInputElement>('generic-input input[type="password"]')?.value,
    ).toBe('');
    expect(JSON.stringify(service.credentials())).not.toContain(rawSecret);
  });

  it('clears apiKey control when credential registration fails', () => {
    flushInitialRequests();

    component.form().value.set({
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
    expect(component.form.apiKey().value()).toBe('');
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
    expect(element.textContent).toContain('Modelos disponibles en el proveedor');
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

    component.form().value.set({
      providerKey: 'google',
      displayName: 'Google Test',
      apiKey: 'sk-abcdef123456',
    });

    component.isSubmitting.set(true);
    component.submit();
    fixture.detectChanges();

    httpTesting.expectNone('/api' + LLM_CREDENTIALS_ENDPOINT);
  });

  it('disables the model action buttons while any connectivity test is in flight', () => {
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
    // Test and register buttons of both models are disabled while one test runs
    expect(buttons.length).toBe(4);
    expect(buttons.every(button => button.disabled)).toBe(true);
  });

  it('opens the model creation screen with the credential and model preselected', () => {
    flushInitialRequests();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const cred = service.credentials()[0];
    component.onDiscoverModels(cred.id);
    httpTesting
      .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/' + cred.id + '/discover-models')
      .flush({ items: [{ modelId: 'gpt-4o' }] });
    fixture.detectChanges();

    component.onRegisterModel(component.discoveredModels()[0]);

    expect(navigate).toHaveBeenCalledWith(['/admin/llm/models'], {
      queryParams: { credentialId: cred.id, modelId: 'gpt-4o' },
    });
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

  describe('connected screen states', () => {
    function element(): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    function findButton(label: string): HTMLButtonElement | undefined {
      return Array.from(
        element().querySelectorAll<HTMLButtonElement>('generic-button button'),
      ).find(b => b.textContent?.includes(label));
    }

    function discoverFirstCredential(
      models: Record<string, unknown>[] = [{ modelId: 'gpt-4o', name: 'GPT-4o' }],
    ): string {
      const credId = service.credentials()[0].id;
      component.onDiscoverModels(credId);
      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/' + credId + '/discover-models')
        .flush(models);
      fixture.detectChanges();
      return credId;
    }

    it('shows the loading spinner while the initial requests are pending', () => {
      fixture.detectChanges();

      expect(component.isLoading()).toBe(true);
      expect(element().querySelector('.loading-state generic-spinner')).not.toBeNull();
      expect(element().textContent).not.toContain('No hay credenciales configuradas');

      httpTesting.expectOne('/api' + LLM_PROVIDERS_ENDPOINT).flush(mockProviders);
      httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT).flush(mockCredentials);
      fixture.detectChanges();

      expect(component.isLoading()).toBe(false);
      expect(element().querySelector('.loading-state')).toBeNull();
      expect(element().querySelector('app-llm-provider-credentials-table')).not.toBeNull();
    });

    it('renders only what the backend returns, with no in-memory providers or credentials', () => {
      flushInitialRequests([], []);

      expect(element().querySelectorAll('select option').length).toBe(0);
      expect(component.form.providerKey().value()).toBe('');
      expect(element().querySelector('app-llm-provider-credentials-table')).toBeNull();
      expect(element().textContent).toContain('No hay credenciales configuradas');
      expect(element().textContent).not.toContain('OpenAI');
    });

    it('shows the problem detail when credentials fail to load and offers a retry', () => {
      fixture.detectChanges();
      httpTesting.expectOne('/api' + LLM_PROVIDERS_ENDPOINT).flush(mockProviders);
      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT)
        .flush(
          { detail: 'El servicio de LLM no responde.' },
          { status: 503, statusText: 'Service Unavailable' },
        );
      fixture.detectChanges();

      expect(component.hasLoadError()).toBe(true);
      expect(component.errorMessage()).toBe('El servicio de LLM no responde.');
      expect(element().textContent).toContain('El servicio de LLM no responde.');
      expect(findButton('Reintentar')).toBeDefined();
    });

    it('reloads providers and credentials when Reintentar is clicked and clears the error', () => {
      fixture.detectChanges();
      httpTesting
        .expectOne('/api' + LLM_PROVIDERS_ENDPOINT)
        .flush({ detail: 'Gateway caído' }, { status: 502, statusText: 'Bad Gateway' });
      httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT).flush([]);
      fixture.detectChanges();
      expect(component.errorMessage()).toBe('Gateway caído');

      findButton('Reintentar')?.click();
      fixture.detectChanges();

      expect(component.hasLoadError()).toBe(false);
      expect(component.errorMessage()).toBeNull();
      httpTesting.expectOne('/api' + LLM_PROVIDERS_ENDPOINT).flush(mockProviders);
      httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT).flush(mockCredentials);
      fixture.detectChanges();

      expect(findButton('Reintentar')).toBeUndefined();
      expect(element().textContent).toContain('OpenAI Production');
      expect(component.form.providerKey().value()).toBe('openai');
    });

    it('does not overwrite a provider the user already picked when providers reload', () => {
      component.form.providerKey().value.set('mistral');

      flushInitialRequests();

      expect(component.form.providerKey().value()).toBe('mistral');
    });

    it('resets the form to the first provider after a successful registration', () => {
      flushInitialRequests();
      component.form().value.set({
        providerKey: 'anthropic',
        displayName: 'Anthropic Prod',
        apiKey: 'sk-ant-12345678',
      });

      component.submit();
      expect(component.isSubmitting()).toBe(true);
      fixture.detectChanges();
      expect(findButton('Guardando…')?.disabled).toBe(true);

      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT)
        .flush({ credentialId: 'cred-009', displayName: 'Anthropic Prod', status: 'ACTIVE' });
      fixture.detectChanges();

      expect(component.isSubmitting()).toBe(false);
      expect(component.form().value()).toEqual({
        providerKey: 'openai',
        displayName: '',
        apiKey: '',
      });
      expect(component.successMessage()).toBe(
        'Credencial "Anthropic Prod" registrada exitosamente con clave enmascarada.',
      );
    });

    it('rejects an API key shorter than 8 characters without calling the backend', () => {
      flushInitialRequests();
      component.form().value.set({ providerKey: 'openai', displayName: 'OpenAI', apiKey: 'sk-1' });

      component.submit();

      expect(component.errorMessage()).toContain('al menos 8 caracteres');
      httpTesting.expectNone('/api' + LLM_CREDENTIALS_ENDPOINT);
    });

    it('rejects a display name shorter than 3 characters without calling the backend', () => {
      flushInitialRequests();
      component
        .form()
        .value.set({ providerKey: 'openai', displayName: 'AB', apiKey: 'sk-12345678' });

      component.submit();

      expect(component.errorMessage()).toContain('Por favor complete todos los campos requeridos');
      httpTesting.expectNone('/api' + LLM_CREDENTIALS_ENDPOINT);
    });

    it.each([
      ['a name of only spaces', { displayName: '     ' }],
      ['an API key of only spaces', { apiKey: '          ' }],
    ])('rejects %s without calling the backend', (_case, override) => {
      // GIVEN
      flushInitialRequests();
      component.form().value.set({
        providerKey: 'openai',
        displayName: 'OpenAI Prod',
        apiKey: 'sk-12345678',
        ...override,
      });

      // WHEN
      component.submit();

      // THEN
      expect(component.form().invalid()).toBe(true);
      httpTesting.expectNone('/api' + LLM_CREDENTIALS_ENDPOINT);
    });

    it('shows the field errors only after a failed submit and hides them after a registration', () => {
      // GIVEN an invalid form nobody tried to submit yet
      flushInitialRequests();
      component.form().value.set({ providerKey: 'openai', displayName: 'AB', apiKey: 'sk-1' });
      fixture.detectChanges();
      expect(element().textContent).not.toContain('Ingresá un nombre de al menos 3 caracteres.');

      // WHEN it is submitted
      component.submit();
      fixture.detectChanges();

      // THEN every invalid field says why
      expect(element().textContent).toContain('Ingresá un nombre de al menos 3 caracteres.');
      expect(element().textContent).toContain('Ingresá la clave de API (mínimo 8 caracteres).');
      expect(element().textContent).not.toContain('Elegí un proveedor.');

      // WHEN a valid credential is then registered
      component.form().value.set({
        providerKey: 'openai',
        displayName: 'OpenAI Prod',
        apiKey: 'sk-12345678',
      });
      component.submit();
      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT)
        .flush({ credentialId: 'cred-010', displayName: 'OpenAI Prod', status: 'ACTIVE' });
      fixture.detectChanges();

      // THEN the fresh form shows no errors
      expect(component.form().touched()).toBe(false);
      expect(element().textContent).not.toContain('Ingresá un nombre de al menos 3 caracteres.');
    });

    it('uses the message field of the error body when there is no detail', () => {
      flushInitialRequests();
      component.form().value.set({
        providerKey: 'openai',
        displayName: 'OpenAI Prod',
        apiKey: 'sk-12345678',
      });

      component.submit();
      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT)
        .flush({ message: 'Nombre duplicado' }, { status: 409, statusText: 'Conflict' });

      expect(component.errorMessage()).toBe('Nombre duplicado');
      expect(component.isSubmitting()).toBe(false);
    });

    it('clears the previous success banner when a new action starts', () => {
      flushInitialRequests();
      component.successMessage.set('Credencial registrada.');

      component.onDiscoverModels(service.credentials()[0].id);

      expect(component.successMessage()).toBeNull();
      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-001/discover-models')
        .flush([]);
    });

    it('shows the discovery spinner and blocks the table actions while discovering', () => {
      flushInitialRequests();

      component.onDiscoverModels('cred-001');
      fixture.detectChanges();

      expect(component.isDiscovering()).toBe(true);
      expect(element().querySelector('.loading-card generic-spinner')).not.toBeNull();
      const tableButtons = Array.from(
        element().querySelectorAll<HTMLButtonElement>(
          'app-llm-provider-credentials-table button.kebab',
        ),
      ).flatMap(kebab => {
        kebab.click();
        fixture.detectChanges();
        return Array.from(
          kebab.parentElement?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
        );
      });
      expect(tableButtons.length).toBeGreaterThan(0);
      expect(tableButtons.every(b => b.disabled)).toBe(true);

      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-001/discover-models')
        .flush([]);
      fixture.detectChanges();

      expect(element().querySelector('.loading-card')).toBeNull();
    });

    it('reports zero discovered models without rendering the models card', () => {
      flushInitialRequests();

      discoverFirstCredential([]);

      expect(component.successMessage()).toBe(
        'Se descubrieron 0 modelos para la credencial seleccionada.',
      );
      expect(element().querySelector('.models-card')).toBeNull();
    });

    it('shows the backend detail and no models card when discovery fails', () => {
      flushInitialRequests();

      component.onDiscoverModels('cred-001');
      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-001/discover-models')
        .flush(
          { detail: 'El proveedor no respondió a tiempo.' },
          { status: 504, statusText: 'Gateway Timeout' },
        );
      fixture.detectChanges();

      expect(component.isDiscovering()).toBe(false);
      expect(component.errorMessage()).toBe('El proveedor no respondió a tiempo.');
      expect(element().querySelector('.models-card')).toBeNull();
      expect(component.hasLoadError()).toBe(false);
      expect(findButton('Reintentar')).toBeUndefined();
    });

    it('renders the context window only for models that report it', () => {
      flushInitialRequests();

      discoverFirstCredential([
        { modelId: 'gpt-4o', name: 'GPT-4o', contextWindow: 128000 },
        { modelId: 'gpt-mystery', name: 'GPT Mystery' },
      ]);

      const specs = element().querySelectorAll('.model-spec');
      expect(specs.length).toBe(1);
      expect(specs[0].textContent).toContain('128000 tokens');
    });

    it('shows the ProblemDetails detail when the service fails with an ApiError', () => {
      flushInitialRequests();
      const problem = {
        type: 'https://errors.tpi/provider-unavailable',
        title: 'Provider unavailable',
        status: 503,
        detail: 'OpenAI no está disponible en este momento.',
        instance: '/api/backoffice/llm/provider-credentials/cred-001/discover-models',
        requestId: 'req-1',
      };
      vi.spyOn(service, 'discoverModels').mockReturnValue(
        throwError(() => new ApiError(problem, 'provider-unavailable')),
      );

      component.onDiscoverModels('cred-001');

      expect(component.errorMessage()).toBe('OpenAI no está disponible en este momento.');
    });

    it('falls back to the Spanish default message for unknown errors', () => {
      flushInitialRequests();
      vi.spyOn(service, 'discoverModels').mockReturnValue(throwError(() => 'unexpected'));

      component.onDiscoverModels('cred-001');

      expect(component.errorMessage()).toBe('Error al descubrir modelos.');
    });

    it('falls back to the credential id on the badge when the credential is not listed', () => {
      flushInitialRequests();

      service.selectedCredentialId.set('cred-unknown');

      expect(component.selectedCredentialName()).toBe('cred-unknown');
    });

    it('does not call the backend when testing a model without a selected credential', () => {
      flushInitialRequests();

      component.onTestModel({ modelId: 'gpt-4o', displayName: 'GPT-4o' });

      expect(component.errorMessage()).toBe('No hay ninguna credencial seleccionada para probar.');
      expect(component.testingModelId()).toBeNull();
      httpTesting.expectNone('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-001/test-model');
    });

    it('ignores a second connectivity test while one is in flight', () => {
      flushInitialRequests();
      discoverFirstCredential([
        { modelId: 'gpt-4o', name: 'GPT-4o' },
        { modelId: 'gpt-4o-mini', name: 'GPT-4o Mini' },
      ]);
      const [first, second] = component.discoveredModels();

      component.onTestModel(first);
      component.onTestModel(second);
      fixture.detectChanges();

      expect(component.testingModelId()).toBe('gpt-4o');
      expect(element().textContent).toContain('Probando…');
      const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-001/test-model');
      expect(req.request.body).toEqual({ modelId: 'gpt-4o' });
      req.flush({ modelId: 'gpt-4o', success: true, latencyMs: 10 });
    });

    it('uses the generic Spanish message when a failed test has no backend message', () => {
      flushInitialRequests();
      discoverFirstCredential();

      component.onTestModel(component.discoveredModels()[0]);
      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-001/test-model')
        .flush({ modelId: 'gpt-4o', success: false, latencyMs: 0 });
      fixture.detectChanges();

      expect(component.errorMessage()).toBe(
        'Fallo en la prueba de conectividad con el modelo GPT-4o.',
      );
      expect(element().textContent).toContain('ESTADO: ERROR');
    });

    it('releases the testing lock and shows the detail when the test request fails', () => {
      flushInitialRequests();
      discoverFirstCredential();

      component.onTestModel(component.discoveredModels()[0]);
      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-001/test-model')
        .flush({ detail: 'Cuota agotada' }, { status: 429, statusText: 'Too Many Requests' });
      fixture.detectChanges();

      expect(component.testingModelId()).toBeNull();
      expect(component.testResult()).toBeNull();
      expect(component.errorMessage()).toBe('Cuota agotada');
      expect(findButton('Probar conectividad')?.disabled).toBe(false);
    });

    it('renders the confirmation modal with the credential name and closes it on Cancelar', () => {
      flushInitialRequests();

      component.onInitiateDisable('cred-002');
      fixture.detectChanges();

      expect(element().querySelector('generic-modal')).not.toBeNull();
      expect(element().textContent).toContain('Anthropic Staging');

      findButton('Cancelar')?.click();
      fixture.detectChanges();

      expect(component.pendingDisableCredential()).toBeNull();
      expect(element().querySelector('generic-modal')).toBeNull();
      httpTesting.expectNone('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-002');
    });

    it('does not open the modal for an unknown credential', () => {
      flushInitialRequests();

      component.onInitiateDisable('cred-unknown');

      expect(component.pendingDisableCredential()).toBeNull();
    });

    it('does nothing when confirming without a pending credential', () => {
      flushInitialRequests();

      component.confirmDisable();

      expect(component.isDisabling()).toBe(false);
      httpTesting.expectNone(req => req.method === 'DELETE');
    });

    it('closes the modal, shows the detail and keeps the credential active when disabling fails', () => {
      flushInitialRequests();
      component.onInitiateDisable('cred-001');

      component.confirmDisable();
      expect(component.isDisabling()).toBe(true);
      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-001')
        .flush(
          { detail: 'La credencial está en uso por el modelo activo.' },
          { status: 409, statusText: 'Conflict' },
        );
      fixture.detectChanges();

      expect(component.isDisabling()).toBe(false);
      expect(component.pendingDisableCredential()).toBeNull();
      expect(component.errorMessage()).toBe('La credencial está en uso por el modelo activo.');
      expect(service.credentials().find(c => c.id === 'cred-001')?.active).toBe(true);
    });
  });

  // Every flow below goes through the template bindings, so removing one of them fails a test.
  describe('connected screen through the DOM', () => {
    const RAW_SECRET = 'sk-dom-secret-key-87654321';

    function host(): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    /** A button of the screen, or an entry of a row's three-dots menu (opened the first time). */
    function button(label: string, scope: ParentNode = host()): HTMLButtonElement {
      const withLabel = (selector: string): HTMLButtonElement | undefined =>
        Array.from(scope.querySelectorAll<HTMLButtonElement>(selector)).find(candidate =>
          (candidate.textContent ?? '').includes(label),
        );
      let found = withLabel('generic-button button');
      if (!found && scope.querySelector('[role="menuitem"]') === null) {
        scope.querySelector<HTMLButtonElement>('button.kebab')?.click();
        fixture.detectChanges();
      }
      found ??= withLabel('[role="menuitem"]');
      if (!found) {
        throw new Error(`No button "${label}"`);
      }
      return found;
    }

    function fill(selector: string, value: string): void {
      const control = host().querySelector<HTMLInputElement | HTMLSelectElement>(selector);
      if (!control) {
        throw new Error(`No control ${selector}`);
      }
      control.value = value;
      control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? 'change' : 'input'));
      fixture.detectChanges();
    }

    function rowOf(displayName: string): HTMLTableRowElement {
      const row = Array.from(host().querySelectorAll<HTMLTableRowElement>('tbody tr')).find(
        candidate => (candidate.textContent ?? '').includes(displayName),
      );
      if (!row) {
        throw new Error(`No row for ${displayName}`);
      }
      return row;
    }

    function modal(): HTMLElement | null {
      return host().querySelector('generic-modal [role="dialog"]');
    }

    function apiKeyInput(): HTMLInputElement | null {
      return host().querySelector<HTMLInputElement>('generic-input input[type="password"]');
    }

    function fillCredentialForm(): void {
      fill('generic-select select', 'google');
      fill('generic-input input[type="text"]', 'Google Production API');
      fill('generic-input input[type="password"]', RAW_SECRET);
    }

    function discoverFromRow(displayName: string, credentialId: string): void {
      button('Descubrir modelos', rowOf(displayName)).click();
      fixture.detectChanges();
      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/' + credentialId + '/discover-models')
        .flush([{ modelId: 'gpt-4o', name: 'GPT-4o (Omni)', contextWindow: 128000 }]);
      fixture.detectChanges();
    }

    it('submit_formRootOnTheForm_preventsTheNativeSubmitAndPostsOnce', () => {
      // GIVEN a valid credential typed in the real inputs
      flushInitialRequests();
      fillCredentialForm();
      const formElement = host().querySelector<HTMLFormElement>('form.credential-form');
      const event = new Event('submit', { bubbles: true, cancelable: true });

      // WHEN the browser submits the form
      formElement?.dispatchEvent(event);
      fixture.detectChanges();

      // THEN FormRoot keeps the page and the browser validation out, and one POST goes out
      expect(event.defaultPrevented).toBe(true);
      expect(formElement?.hasAttribute('novalidate')).toBe(true);
      httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT).flush({
        credential_id: 'cred-011',
        display_name: 'Google Production API',
        status: 'ACTIVE',
      });
    });

    it('registers through the real inputs and Guardar credencial, then clears the API key field', () => {
      flushInitialRequests();

      fillCredentialForm();
      button('Guardar credencial').click();
      fixture.detectChanges();

      const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        provider_key: 'google',
        display_name: 'Google Production API',
        configuration: {},
        secrets: { apiKey: RAW_SECRET },
      });
      req.flush({
        credential_id: 'cred-003',
        provider_key: 'google',
        display_name: 'Google Production API',
        status: 'ACTIVE',
        created_at: '2026-10-04T21:00:00Z',
      });
      fixture.detectChanges();

      expect(host().textContent).toContain('Operación exitosa');
      expect(rowOf('Google Production API').textContent).toContain(DEFAULT_MASKED_SECRET);
      expect(apiKeyInput()?.value).toBe('');
      expect(host().textContent).not.toContain(RAW_SECRET);
      expect(JSON.stringify(service.credentials())).not.toContain(RAW_SECRET);
    });

    it('clears the API key field when the registration submitted from the form fails', () => {
      flushInitialRequests();

      fillCredentialForm();
      button('Guardar credencial').click();
      fixture.detectChanges();

      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT)
        .flush({ detail: 'Credencial inválida' }, { status: 400, statusText: 'Bad Request' });
      fixture.detectChanges();

      expect(host().textContent).toContain('Credencial inválida');
      expect(apiKeyInput()?.value).toBe('');
      expect(JSON.stringify(service.credentials())).not.toContain(RAW_SECRET);
    });

    it('discovers the models of a credential from the Descubrir modelos button of its row', () => {
      flushInitialRequests();

      discoverFromRow('Anthropic Staging', 'cred-002');

      expect(host().textContent).toContain('Modelos disponibles en el proveedor');
      expect(host().textContent).toContain('Credencial: Anthropic Staging');
      expect(host().textContent).toContain('GPT-4o (Omni)');
      expect(rowOf('Anthropic Staging').textContent).toContain('Seleccionada');
    });

    it('tests a model from its Probar Conectividad button and renders the result', () => {
      flushInitialRequests();
      discoverFromRow('OpenAI Production', 'cred-001');

      button('Probar conectividad').click();
      fixture.detectChanges();

      const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-001/test-model');
      expect(req.request.body).toEqual({ modelId: 'gpt-4o' });
      req.flush({ modelId: 'gpt-4o', success: true, latencyMs: 72, message: 'OK' });
      fixture.detectChanges();

      const result = host().querySelector('.test-result-box');
      expect(result?.textContent).toContain('ESTADO: OK');
      expect(result?.textContent).toContain('72 ms');
    });

    it('disables a credential from its row through the modal and shows it as Inactiva', () => {
      flushInitialRequests();

      button('Desactivar', rowOf('OpenAI Production')).click();
      fixture.detectChanges();

      const dialog = modal();
      if (!dialog) {
        throw new Error('The disable modal did not open');
      }
      expect(dialog.textContent).toContain('OpenAI Production');

      button('Confirmar deshabilitación', dialog).click();
      fixture.detectChanges();

      const req = httpTesting.expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-001');
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();

      expect(modal()).toBeNull();
      const row = rowOf('OpenAI Production');
      expect(row.textContent).toContain('Inactiva');
      expect(row.textContent).not.toContain('Desactivar');
    });

    it('locks the table and the modal while the credential is being disabled', () => {
      flushInitialRequests();

      button('Desactivar', rowOf('OpenAI Production')).click();
      fixture.detectChanges();
      button('Confirmar deshabilitación', modal() ?? host()).click();
      fixture.detectChanges();

      const dialog = modal();
      if (!dialog) {
        throw new Error('The disable modal closed while disabling');
      }
      expect(button('Deshabilitando…', dialog).disabled).toBe(true);
      expect(button('Cancelar', dialog).disabled).toBe(true);
      expect(dialog.querySelector('button[aria-label="Cerrar"]')).toBeNull();
      expect(button('Descubrir modelos', rowOf('Anthropic Staging')).disabled).toBe(true);
      expect(button('Desactivar', rowOf('Anthropic Staging')).disabled).toBe(true);

      httpTesting
        .expectOne('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-001')
        .flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();

      expect(button('Descubrir modelos', rowOf('Anthropic Staging')).disabled).toBe(false);
    });

    it('closes the modal from its close button without calling the backend', () => {
      flushInitialRequests();

      button('Desactivar', rowOf('OpenAI Production')).click();
      fixture.detectChanges();

      const close = modal()?.querySelector<HTMLButtonElement>('button[aria-label="Cerrar"]');
      if (!close) {
        throw new Error('The disable modal has no close button');
      }
      close.click();
      fixture.detectChanges();

      expect(modal()).toBeNull();
      httpTesting.expectNone('/api' + LLM_CREDENTIALS_ENDPOINT + '/cred-001');
      expect(rowOf('OpenAI Production').textContent).toContain('Activa');

      // The kit hides the dialog by itself; only a cancelled request lets it open again
      button('Desactivar', rowOf('OpenAI Production')).click();
      fixture.detectChanges();

      expect(modal()?.textContent).toContain('OpenAI Production');
    });
  });
});
