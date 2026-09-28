import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';

import { ReadContractsService } from './read-contracts.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }
}

describe('ReadContractsService', () => {
  let httpService: HttpGenericServiceStub;
  let service: ReadContractsService;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(ReadContractsService);
  });

  it('contractsResource_called_queriesTheGatewayPrivatePath', () => {
    // GIVEN / WHEN
    service.contractsResource();

    // THEN: HttpGenericService prepends "/api" -> /api/backoffice/reports/contracts
    expect(httpService.capturedRequestFns[0]()).toBe('/backoffice/reports/contracts');
  });
});
