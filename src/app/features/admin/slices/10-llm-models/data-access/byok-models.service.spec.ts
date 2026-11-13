import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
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

import { ByokModelsService } from './byok-models.service';
import { toByokRequest } from './byok-models.models';

describe('ByokModelsService', () => {
  let service: ByokModelsService;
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
  });

  afterEach(() => http.verify());

  beforeEach(() => {
    service = TestBed.inject(ByokModelsService);
  });

  it('resource_readsTheMarksQuietly_andConvertsToCamelCase', async () => {
    const models = TestBed.runInInjectionContext(() => service.resource(() => true));
    TestBed.tick();
    const request = http.expectOne('/api/llm/admin/byok-models');
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush([
      {
        deployment_id: 'd1',
        provider: 'openai',
        model_id: 'gpt-x',
        display_name: 'GPT X',
        tutor_enabled: true,
        code_agent_enabled: false,
      },
    ]);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(models.value()).toEqual([
      {
        deploymentId: 'd1',
        provider: 'openai',
        modelId: 'gpt-x',
        displayName: 'GPT X',
        tutorEnabled: true,
        codeAgentEnabled: false,
      },
    ]);
  });

  it('resource_doesNotFetchOutsideThePlatformScope', () => {
    TestBed.runInInjectionContext(() => service.resource(() => false));
    TestBed.tick();
    http.expectNone('/api/llm/admin/byok-models');
  });

  it('save_putsOnlyTheDeploymentAndTheTwoMarks_inSnakeCase', () => {
    const body = toByokRequest([
      {
        deploymentId: 'd1',
        provider: 'openai',
        modelId: 'gpt-x',
        displayName: 'GPT X',
        tutorEnabled: true,
        codeAgentEnabled: true,
      },
    ]);
    let saved: unknown;
    service.save(body).subscribe(value => (saved = value));
    const request = http.expectOne('/api/llm/admin/byok-models');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      models: [{ deployment_id: 'd1', tutor_enabled: true, code_agent_enabled: true }],
    });
    request.flush({
      items: [{ deployment_id: 'd1', tutor_enabled: true, code_agent_enabled: true }],
    });
    expect(saved).toEqual([{ deploymentId: 'd1', tutorEnabled: true, codeAgentEnabled: true }]);
  });
});
