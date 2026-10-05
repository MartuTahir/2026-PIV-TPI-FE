import { HttpContext, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { EMPTY, Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';

import { CreateLlmModelRequest } from './llm-model.models';
import { LLM_MODELS_ENDPOINT, LlmModelsService } from './llm-models.service';

interface PostCall {
  url: string;
  body: unknown;
  options?: { context?: HttpContext };
}

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  readonly postCalls: PostCall[] = [];
  readonly deleteCalls: { url: string; options?: { context?: HttpContext } }[] = [];

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }

  post<T, B>(url: string, body: B, options?: { context?: HttpContext }): Observable<T> {
    this.postCalls.push({ url, body, options });
    return EMPTY;
  }

  delete<T>(url: string, options?: { context?: HttpContext }): Observable<T> {
    this.deleteCalls.push({ url, options });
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

  it('creates a model through POST with the deploy request, skipping case conversion', () => {
    const request: CreateLlmModelRequest = {
      credentialId: 'credential-x',
      modelName: 'model-x',
      modelVersion: 'v1',
      function: 'TUTOR',
      temperature: 0.5,
      maxTokens: 500,
    };

    service.create(request).subscribe();

    expect(httpService.postCalls[0].url).toBe(LLM_MODELS_ENDPOINT);
    expect(httpService.postCalls[0].body).toBe(request);
    expect(httpService.postCalls[0].options?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('activates a model through POST to its activate endpoint, skipping case conversion', () => {
    service.activate('m-1').subscribe();

    expect(httpService.postCalls[0].url).toBe('/backoffice/llm/models/m-1/activate');
    expect(httpService.postCalls[0].options?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('retires a model through DELETE, skipping case conversion', () => {
    service.retire('m-1').subscribe();

    expect(httpService.deleteCalls[0].url).toBe('/backoffice/llm/models/m-1');
    expect(httpService.deleteCalls[0].options?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('encodes the model id in the URL', () => {
    service.retire('m 1/x').subscribe();

    expect(httpService.deleteCalls[0].url).toBe('/backoffice/llm/models/m%201%2Fx');
  });
});
