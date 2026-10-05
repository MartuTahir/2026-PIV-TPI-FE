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
        value: 10,
        version: 3,
        status: 'CONFIRMED',
        value_type: 'NUMBER',
        updated_at: '2026-10-01T10:00:00Z',
        source_team: 'Tema 03 (Desafios)',
      },
    ]);
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN
    expect(resource.value()).toEqual([
      {
        key: 'PAR-01',
        name: 'Base points',
        value: 10,
        version: 3,
        status: 'CONFIRMED',
        valueType: 'NUMBER',
        updatedAt: '2026-10-01T10:00:00Z',
        sourceTeam: 'Tema 03 (Desafios)',
      },
    ]);
  });

  it('parametersResource_valueWithCamelCaseKeys_keepsTheKeysOfTheValueUntouched', async () => {
    // GIVEN
    const service = TestBed.inject(ParametersService);
    const resource = TestBed.runInInjectionContext(() => service.parametersResource());
    TestBed.tick();

    // WHEN
    httpTesting
      .expectOne('/api/backoffice/parameters')
      .flush([
        { key: 'PAR-12', value: { initialLives: 3, maxLives: 3 }, version: 1, status: 'CONFIRMED' },
      ]);
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN
    expect(resource.value()?.[0].value).toEqual({ initialLives: 3, maxLives: 3 });
  });
});
