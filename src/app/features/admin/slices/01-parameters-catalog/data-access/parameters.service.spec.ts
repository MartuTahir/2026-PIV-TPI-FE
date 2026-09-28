import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';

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
    expect(PARAMETERS_ENDPOINT).toBe('/administration/parameters');
  });
});
