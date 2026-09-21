import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';

import { IngestionMonitorService } from './ingestion-monitor.service';

class HttpGenericServiceStub {
  capturedRequestFn: (() => string | HttpResourceRequest | undefined) | undefined;

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFn = urlOrRequestFn;
    return {} as HttpResourceRef<T | undefined>;
  }
}

describe('IngestionMonitorService', () => {
  let httpService: HttpGenericServiceStub;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    TestBed.inject(IngestionMonitorService);
  });

  it('queries the tentative ingestion events endpoint', () => {
    expect(httpService.capturedRequestFn?.()).toBe('/reports/ingestion/events');
  });
});
