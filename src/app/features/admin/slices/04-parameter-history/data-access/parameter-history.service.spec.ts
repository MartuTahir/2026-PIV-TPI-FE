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
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';

import {
  buildHistoryUrl,
  formatHistoryAuthor,
  ParameterHistoryService,
} from './parameter-history.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }
}

describe('formatHistoryAuthor', () => {
  it('should return Sistema with the SYSTEM label when there is no author', () => {
    expect(formatHistoryAuthor(null)).toEqual({ displayName: 'Sistema', tooltip: 'SYSTEM' });
    expect(formatHistoryAuthor(undefined)).toEqual({ displayName: 'Sistema', tooltip: 'SYSTEM' });
    expect(formatHistoryAuthor('')).toEqual({ displayName: 'Sistema', tooltip: 'SYSTEM' });
  });

  it('should return Sistema and keep the original SYSTEM identifier', () => {
    expect(formatHistoryAuthor('SYSTEM')).toEqual({ displayName: 'Sistema', tooltip: 'SYSTEM' });
  });

  it('should return Sistema and keep SYSTEM_SEED apart from SYSTEM', () => {
    expect(formatHistoryAuthor('SYSTEM_SEED')).toEqual({
      displayName: 'Sistema',
      tooltip: 'SYSTEM_SEED',
    });
  });

  it('should resolve user info from userMap when present', () => {
    const userMap = new Map([['u-123', { fullName: 'Luciano Paz', email: 'lpaz@example.com' }]]);
    expect(formatHistoryAuthor('u-123', userMap)).toEqual({
      displayName: 'Luciano Paz',
      email: 'lpaz@example.com',
      tooltip: 'u-123',
    });
  });

  it('should omit email if fullName is already the email', () => {
    const userMap = new Map([
      ['u-123', { fullName: 'lpaz@example.com', email: 'lpaz@example.com' }],
    ]);
    expect(formatHistoryAuthor('u-123', userMap)).toEqual({
      displayName: 'lpaz@example.com',
      email: undefined,
      tooltip: 'u-123',
    });
  });

  it('should fallback to changedBy when user is not found in map', () => {
    const userMap = new Map();
    expect(formatHistoryAuthor('unknown-uuid', userMap)).toEqual({
      displayName: 'unknown-uuid',
      tooltip: 'unknown-uuid',
    });
  });
});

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

  it('should query the users directory', () => {
    service.usersDirectoryResource();

    expect(httpService.capturedRequestFns[0]()).toBe('/api/users');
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
