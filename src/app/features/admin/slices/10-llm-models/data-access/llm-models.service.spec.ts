import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { EMPTY, Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';

import { CreateLlmModelRequest } from './llm-model.models';
import { LLM_MODELS_ENDPOINT, LlmModelsService } from './llm-models.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  readonly postCalls: { url: string; body: unknown }[] = [];
  readonly deleteCalls: string[] = [];

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }

  post<T, B>(url: string, body: B): Observable<T> {
    this.postCalls.push({ url, body });
    return EMPTY;
  }

  delete<T>(url: string): Observable<T> {
    this.deleteCalls.push(url);
    return EMPTY;
  }
}

describe('LlmModelsService', () => {
  let httpService: HttpGenericServiceStub;
  let service: LlmModelsService;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(LlmModelsService);
  });

  it('queries the model catalog through HttpGenericService', () => {
    service.modelsResource();

    expect(httpService.capturedRequestFns[0]()).toBe(LLM_MODELS_ENDPOINT);
    expect(LLM_MODELS_ENDPOINT).toBe('/backoffice/llm/models');
  });

  it('creates a model through POST with the deploy request', () => {
    const request: CreateLlmModelRequest = {
      credentialId: 'credential-x',
      modelName: 'model-x',
      modelVersion: 'v1',
      function: 'TUTOR',
      temperature: 0.5,
      maxTokens: 500,
    };

    service.create(request);

    expect(httpService.postCalls[0].url).toBe(LLM_MODELS_ENDPOINT);
    expect(httpService.postCalls[0].body).toBe(request);
  });

  it('activates a model through POST to its activate endpoint', () => {
    service.activate('m-1');

    expect(httpService.postCalls[0].url).toBe('/backoffice/llm/models/m-1/activate');
  });

  it('retires a model through DELETE', () => {
    service.retire('m-1');

    expect(httpService.deleteCalls[0]).toBe('/backoffice/llm/models/m-1');
  });
});
