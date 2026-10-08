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

describe('ReadContractsService wire contract', () => {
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

  it('contractsResource_snakeCaseResponse_readsCamelCaseFields', async () => {
    // GIVEN
    const service = TestBed.inject(ReadContractsService);
    const resource = TestBed.runInInjectionContext(() => service.contractsResource());
    TestBed.tick();

    // WHEN
    httpTesting.expectOne('/api/backoffice/reports/contracts').flush([
      {
        source_team: 'T03',
        source_name: 'Challenges',
        topic: 'challenges.events',
        mechanism: 'KAFKA',
        event_types: ['CHALLENGE_COMPLETED'],
        contract_status: 'AGREED',
        contract_version: '1.0',
        freshness: 'FRESH',
        last_event_at: '2026-10-01T10:00:00Z',
        events_processed: 12,
        duplicates_discarded: 1,
        dead_lettered: 0,
        minutes_since_last_event: 4,
        threshold_minutes: 15,
      },
    ]);
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN
    expect(resource.value()).toEqual([
      {
        sourceTeam: 'T03',
        sourceName: 'Challenges',
        topic: 'challenges.events',
        mechanism: 'KAFKA',
        eventTypes: ['CHALLENGE_COMPLETED'],
        contractStatus: 'AGREED',
        contractVersion: '1.0',
        freshness: 'FRESH',
        lastEventAt: '2026-10-01T10:00:00Z',
        eventsProcessed: 12,
        duplicatesDiscarded: 1,
        deadLettered: 0,
        minutesSinceLastEvent: 4,
        thresholdMinutes: 15,
      },
    ]);
  });
});
