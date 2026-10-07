import {
  HttpResourceRef,
  HttpResourceRequest,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';

import { PARAMETERS_ENDPOINT, ParametersService } from './parameters.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }
}

describe('ParametersService', () => {
  let httpService: HttpGenericServiceStub;
  let service: ParametersService;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(ParametersService);
  });

  it('should query the parameters registry through HttpGenericService', () => {
    service.parametersResource();

    expect(httpService.capturedRequestFns[0]()).toBe(PARAMETERS_ENDPOINT);
    expect(PARAMETERS_ENDPOINT).toBe('/backoffice/parameters');
  });
});

describe('ParametersService wire contract', () => {
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('parametersResource_snakeCaseResponse_readsCamelCaseFields', async () => {
    // GIVEN
    const service = TestBed.inject(ParametersService);
    const resource = TestBed.runInInjectionContext(() => service.parametersResource());
    TestBed.tick();

    // WHEN
    httpTesting.expectOne('/api/backoffice/parameters').flush([
      {
        key: 'PAR-01',
        name: 'Base points',
        description: 'Base points of a challenge',
        value: 10,
        version: 3,
        status: 'CONFIRMED',
        value_type: 'NUMBER',
        consumers: ['T03'],
        updated_at: '2026-10-01T10:00:00Z',
      },
    ]);
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN
    expect(resource.value()).toEqual([
      {
        key: 'PAR-01',
        name: 'Base points',
        description: 'Base points of a challenge',
        value: 10,
        version: 3,
        status: 'CONFIRMED',
        valueType: 'NUMBER',
        consumers: ['T03'],
        updatedAt: '2026-10-01T10:00:00Z',
      },
    ]);
  });

  // The `value` of a parameter is free JSON, but the interceptor converts every key it reads,
  // dynamic maps included. Registry values must therefore use camelCase or single-word keys
  // (PAR-12 is { initialLives, maxLives }, PAR-14 is { average, dimension }): a snake_case key
  // such as `max_attempts` is read back as `maxAttempts`, and the edit form would send it
  // back changed because the mutation skips the converter.
  it('parametersResource_valueWithSnakeCaseKey_readsTheKeyAsCamelCase', async () => {
    // GIVEN
    const service = TestBed.inject(ParametersService);
    const resource = TestBed.runInInjectionContext(() => service.parametersResource());
    TestBed.tick();

    // WHEN
    httpTesting
      .expectOne('/api/backoffice/parameters')
      .flush([{ key: 'PAR-99', value: { max_attempts: 3 }, version: 1, status: 'CONFIRMED' }]);
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN
    expect(resource.value()?.[0].value).toEqual({ maxAttempts: 3 });
  });
});
