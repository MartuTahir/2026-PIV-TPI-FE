import {
  HttpResourceRef,
  HttpResourceRequest,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';

import { buildHistoryUrl, ParameterHistoryService } from './parameter-history.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }
}

describe('buildHistoryUrl', () => {
  it('should build the history endpoint of a key', () => {
    expect(buildHistoryUrl('PAR-13')).toBe('/backoffice/parameters/PAR-13/history');
  });

  it('should encode the key', () => {
    expect(buildHistoryUrl('PAR 1/x')).toBe('/backoffice/parameters/PAR%201%2Fx/history');
  });

  it('should skip the request while there is no key', () => {
    expect(buildHistoryUrl('')).toBeUndefined();
  });
});

describe('ParameterHistoryService', () => {
  let httpService: HttpGenericServiceStub;
  let service: ParameterHistoryService;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(ParameterHistoryService);
  });

  it('should follow the current key', () => {
    const key = signal('PAR-01');
    service.historyResource(() => key());

    key.set('PAR-13');

    expect(httpService.capturedRequestFns[0]()).toBe('/backoffice/parameters/PAR-13/history');
  });

  it('should query the users directory without a global toast on failure', () => {
    service.usersDirectoryResource();

    const request = httpService.capturedRequestFns[0]() as HttpResourceRequest;
    expect(request.url).toBe('/api/users');
    expect(request.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });
});

describe('ParameterHistoryService wire contract', () => {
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

  it('historyResource_snakeCaseResponse_readsCamelCaseFields', async () => {
    // GIVEN
    const service = TestBed.inject(ParameterHistoryService);
    const resource = TestBed.runInInjectionContext(() => service.historyResource(() => 'PAR-12'));
    TestBed.tick();

    // WHEN
    httpTesting.expectOne('/api/backoffice/parameters/PAR-12/history').flush([
      {
        version: 2,
        value: { initialLives: 3, maxLives: 3 },
        previous_value: { initialLives: 2, maxLives: 3 },
        reason: 'Balance adjustment',
        changed_by: 'usr-admin-1',
        changed_at: '2026-10-01T10:00:00Z',
      },
    ]);
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN
    expect(resource.value()).toEqual([
      {
        version: 2,
        value: { initialLives: 3, maxLives: 3 },
        previousValue: { initialLives: 2, maxLives: 3 },
        reason: 'Balance adjustment',
        changedBy: 'usr-admin-1',
        changedAt: '2026-10-01T10:00:00Z',
      },
    ]);
  });
});
