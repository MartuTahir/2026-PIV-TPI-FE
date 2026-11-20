import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { vi } from 'vitest';

import { AuthService } from '../../../../../core/auth/auth.service';
import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import {
  authInterceptor,
  SKIP_ERROR_TOAST,
} from '../../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { ToastService } from '../../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../../core/services/token-store.service';
import { StudentKeysAdminService } from './student-keys-admin.service';

const SETTINGS = '/api/llm/admin/student-keys/settings';
const PROVIDERS = '/api/llm/admin/student-keys/providers';
const MODELS = '/api/llm/admin/byok-models';
const CATALOG = '/api/llm/admin/byok-models/catalog';

const settings = {
  enabled: true,
  locked: false,
  locked_reason: null,
  disabled_reason: null,
  updated_at: '2026-11-19T10:00:00Z',
  updated_by: 'Ana Admin',
};

const model = {
  deployment_id: 'dep-1',
  provider: 'openai',
  model_id: 'gpt-x',
  display_name: 'GPT X',
  tutor_enabled: false,
  code_agent_enabled: true,
  provider_label: 'OpenAI',
  host: 'api.openai.com',
  retention_class: 'FORCED_NO_STORE',
  accepted_for_assisted_levels: true,
  accepted_by: 'Ana Admin',
  accepted_at: '2026-11-19T10:00:00Z',
  probe_mode: 'MODELS',
};

describe('StudentKeysAdminService', () => {
  let service: StudentKeysAdminService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, caseConverterInterceptor])),
        provideHttpClientTesting(),
        HttpGenericService,
        provideFakeI18n(),
        { provide: AuthService, useValue: { clearLocalSession: vi.fn() } },
        { provide: Router, useValue: { url: '/admin', navigate: vi.fn(), navigateByUrl: vi.fn() } },
        { provide: TokenStoreService, useValue: { patchClaims: vi.fn() } },
        { provide: ToastService, useValue: { error: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(StudentKeysAdminService);
  });

  afterEach(() => http.verify());

  it('reads the settings quietly and maps them to camelCase', () => {
    let result: unknown;
    service.settings().subscribe(value => (result = value));

    const request = http.expectOne(SETTINGS);
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush(settings);

    expect(result).toEqual({
      enabled: true,
      locked: false,
      lockedReason: null,
      disabledReason: null,
      updatedAt: '2026-11-19T10:00:00Z',
      updatedBy: 'Ana Admin',
    });
  });

  it('saves the settings with a quiet PUT and reads the answer', () => {
    let result: unknown;
    service.saveSettings(false).subscribe(value => (result = value));

    const request = http.expectOne(SETTINGS);
    expect(request.request.method).toBe('PUT');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.body).toEqual({ enabled: false });
    request.flush({ ...settings, enabled: false });

    expect((result as { enabled: boolean }).enabled).toBe(false);
  });

  it('reads the providers quietly and maps them to camelCase', () => {
    let result: readonly unknown[] | undefined;
    service.providers().subscribe(value => (result = value));

    const request = http.expectOne(PROVIDERS);
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      providers: [
        {
          provider: 'chatgpt-codex',
          provider_label: 'ChatGPT Codex',
          enabled: false,
          models_total: 0,
          models_enabled: 0,
        },
      ],
    });

    expect(result).toEqual([
      {
        provider: 'chatgpt-codex',
        providerLabel: 'ChatGPT Codex',
        enabled: false,
        modelsTotal: 0,
        modelsEnabled: 0,
      },
    ]);
  });

  it('saves one provider with a quiet PUT to its own path', () => {
    let result: unknown;
    service.saveProvider('chatgpt-codex', true).subscribe(value => (result = value));

    const request = http.expectOne(`${PROVIDERS}/chatgpt-codex`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.body).toEqual({ enabled: true });
    request.flush({
      provider: 'chatgpt-codex',
      provider_label: 'ChatGPT Codex',
      enabled: true,
      models_total: 1,
      models_enabled: 1,
    });

    expect(result).toEqual({
      provider: 'chatgpt-codex',
      providerLabel: 'ChatGPT Codex',
      enabled: true,
      modelsTotal: 1,
      modelsEnabled: 1,
    });
  });

  it('reads the byok models quietly and maps every field to camelCase', () => {
    let result: readonly unknown[] | undefined;
    service.models().subscribe(value => (result = value));

    const request = http.expectOne(MODELS);
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ models: [model] });

    expect(result).toEqual([
      {
        deploymentId: 'dep-1',
        provider: 'openai',
        modelId: 'gpt-x',
        displayName: 'GPT X',
        tutorEnabled: false,
        codeAgentEnabled: true,
        providerLabel: 'OpenAI',
        host: 'api.openai.com',
        retentionClass: 'FORCED_NO_STORE',
        acceptedForAssistedLevels: true,
        acceptedBy: 'Ana Admin',
        acceptedAt: '2026-11-19T10:00:00Z',
        probeMode: 'MODELS',
      },
    ]);
  });

  it('saves the marks quietly, sending them in snake_case', () => {
    let result: readonly unknown[] | undefined;
    service
      .saveModels([
        {
          deploymentId: 'dep-1',
          tutorEnabled: false,
          codeAgentEnabled: true,
          acceptedForAssistedLevels: true,
          probeMode: 'MODELS',
        },
      ])
      .subscribe(value => (result = value));

    const request = http.expectOne(MODELS);
    expect(request.request.method).toBe('PUT');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.body).toEqual({
      models: [
        {
          deployment_id: 'dep-1',
          tutor_enabled: false,
          code_agent_enabled: true,
          accepted_for_assisted_levels: true,
          probe_mode: 'MODELS',
        },
      ],
    });
    request.flush({ models: [model] });

    expect((result as readonly { deploymentId: string }[])[0].deploymentId).toBe('dep-1');
  });

  it('adds a Codex model to the catalog with a quiet POST', () => {
    let result: unknown;
    service.addCatalogModel('gpt-5.6-luna').subscribe(value => (result = value));

    const request = http.expectOne(CATALOG);
    expect(request.request.method).toBe('POST');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.body).toEqual({
      provider: 'chatgpt-codex',
      model_id: 'gpt-5.6-luna',
    });
    request.flush({ ...model, provider: 'chatgpt-codex', model_id: 'gpt-5.6-luna' });

    expect((result as { modelId: string }).modelId).toBe('gpt-5.6-luna');
  });

  it('removes a catalog model with a quiet DELETE of its encoded id', () => {
    let completed = false;
    service.removeCatalogModel('dep 1').subscribe({ complete: () => (completed = true) });

    const request = http.expectOne(`${CATALOG}/dep%201`);
    expect(request.request.method).toBe('DELETE');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush(null, { status: 204, statusText: 'No Content' });

    expect(completed).toBe(true);
  });
});
