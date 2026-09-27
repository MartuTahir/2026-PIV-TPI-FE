import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';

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
    expect(buildHistoryUrl('PAR-13')).toBe('/administration/parameters/PAR-13/history');
  });

  it('should encode the key', () => {
    expect(buildHistoryUrl('PAR 1/x')).toBe('/administration/parameters/PAR%201%2Fx/history');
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

    expect(httpService.capturedRequestFns[0]()).toBe('/administration/parameters/PAR-13/history');
  });
});
