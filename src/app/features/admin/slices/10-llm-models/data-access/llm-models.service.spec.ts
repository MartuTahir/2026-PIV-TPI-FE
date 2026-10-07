import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';

import { CreateLlmModelRequest, LlmModel } from './llm-model.models';
import { LLM_MODELS_ENDPOINT, LlmModelsService } from './llm-models.service';

const API = '/api' + LLM_MODELS_ENDPOINT;

describe('LlmModelsService', () => {
  let service: LlmModelsService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        HttpGenericService,
        LlmModelsService,
      ],
    });

    service = TestBed.inject(LlmModelsService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('modelsResource_queriesTheModelCatalog', () => {
    // WHEN
    TestBed.runInInjectionContext(() => service.modelsResource());
    TestBed.tick();

    // THEN
    const req = httpTesting.expectOne(API);
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('create_sendsTheDeployBodyInSnakeCaseAndReadsTheModelBack', () => {
    // GIVEN
    const request: CreateLlmModelRequest = {
      credentialId: 'credential-x',
      modelName: 'model-x',
      modelVersion: 'v1',
      function: 'TUTOR',
      temperature: 0.5,
      maxTokens: 500,
    };
    let created: LlmModel | undefined;

    // WHEN
    service.create(request).subscribe(model => (created = model));

    // THEN: the wire carries the names DeployModelRequestDto reads (Backoffice #115)
    const req = httpTesting.expectOne(API);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      credential_id: 'credential-x',
      model_name: 'model-x',
      model_version: 'v1',
      function: 'TUTOR',
      temperature: 0.5,
      max_tokens: 500,
    });

    // AND the snake_case response is read back in camelCase
    req.flush({
      id: 'm-1',
      provider: 'openai',
      model_name: 'model-x',
      model_version: 'v1',
      function: 'TUTOR',
      temperature: 0.5,
      max_tokens: 500,
      status: 'ACTIVE',
    });
    expect(created?.modelName).toBe('model-x');
    expect(created?.maxTokens).toBe(500);
  });

  it('activate_postsToTheActivateEndpoint', () => {
    // WHEN
    service.activate('m-1').subscribe();

    // THEN
    const req = httpTesting.expectOne(`${API}/m-1/activate`);
    expect(req.request.method).toBe('POST');
    req.flush(null);
  });

  it('retire_deletesTheModel', () => {
    // WHEN
    service.retire('m-1').subscribe();

    // THEN
    const req = httpTesting.expectOne(`${API}/m-1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('retire_encodesTheModelIdInTheUrl', () => {
    // WHEN
    service.retire('m 1/x').subscribe();

    // THEN
    const req = httpTesting.expectOne(`${API}/m%201%2Fx`);
    req.flush(null);
  });
});
