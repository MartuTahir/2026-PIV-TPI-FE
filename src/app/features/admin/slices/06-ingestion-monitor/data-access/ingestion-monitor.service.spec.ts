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

import { buildEventsRequest, IngestionMonitorService } from './ingestion-monitor.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }
}

describe('IngestionMonitorService', () => {
  let httpService: HttpGenericServiceStub;
  let service: IngestionMonitorService;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(IngestionMonitorService);
  });

  it('freshnessResource_called_queriesFreshnessEndpoint', () => {
    // GIVEN / WHEN
    service.freshnessResource();

    // THEN
    expect(httpService.capturedRequestFns[0]()).toBe('/backoffice/reports/health/freshness');
  });

  it('eventsResource_emptySourceTeam_requestsEverySourceWithLimit', () => {
    // GIVEN / WHEN
    service.eventsResource(() => '');

    // THEN
    expect(httpService.capturedRequestFns[0]()).toEqual({
      url: '/backoffice/reports/ingestion/events',
      params: { limit: 50 },
    });
  });

  it('eventsResource_sourceTeamChanges_requestReflectsCurrentValue', () => {
    // GIVEN
    const sourceTeam = signal('T02');
    service.eventsResource(() => sourceTeam());

    // WHEN
    sourceTeam.set('T03');

    // THEN
    expect(httpService.capturedRequestFns[0]()).toEqual({
      url: '/backoffice/reports/ingestion/events',
      params: { limit: 50, sourceTeam: 'T03' },
    });
  });
});

describe('buildEventsRequest', () => {
  it('buildEventsRequest_sourceTeamGiven_includesSourceTeamParam', () => {
    // GIVEN / WHEN
    const request = buildEventsRequest('T02');

    // THEN
    expect(request.params).toEqual({ limit: 50, sourceTeam: 'T02' });
  });

  it('buildEventsRequest_emptySourceTeam_omitsSourceTeamParam', () => {
    // GIVEN / WHEN
    const request = buildEventsRequest('');

    // THEN
    expect(request.params).toEqual({ limit: 50 });
  });
});

describe('IngestionMonitorService wire contract', () => {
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

  it('freshnessResource_snakeCaseResponse_readsCamelCaseFields', async () => {
    // GIVEN
    const service = TestBed.inject(IngestionMonitorService);
    const resource = TestBed.runInInjectionContext(() => service.freshnessResource());
    TestBed.tick();

    // WHEN
    httpTesting.expectOne('/api/backoffice/reports/health/freshness').flush([
      {
        source_team: 'T03',
        last_event_at: '2026-10-01T10:00:00Z',
        events_processed: 12,
        duplicates_discarded: 1,
        dead_lettered: 0,
        stale: false,
        minutes_since_last_event: 4,
        threshold_minutes: 15,
      },
    ]);
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN
    expect(resource.value()).toEqual([
      {
        sourceTeam: 'T03',
        lastEventAt: '2026-10-01T10:00:00Z',
        eventsProcessed: 12,
        duplicatesDiscarded: 1,
        deadLettered: 0,
        stale: false,
        minutesSinceLastEvent: 4,
        thresholdMinutes: 15,
      },
    ]);
  });

  it('eventsResource_snakeCaseResponse_readsCamelCaseFieldsAndKeepsTheQueryParamName', async () => {
    // GIVEN
    const service = TestBed.inject(IngestionMonitorService);
    const resource = TestBed.runInInjectionContext(() => service.eventsResource(() => 'T03'));
    TestBed.tick();

    // WHEN
    const request = httpTesting.expectOne(
      candidate => candidate.url === '/api/backoffice/reports/ingestion/events',
    );
    request.flush([
      {
        event_id: 'evt-1',
        source_team: 'T03',
        topic: 'challenges.events',
        event_type: 'CHALLENGE_COMPLETED',
        producer: 'tema-03-challenges-service',
        occurred_at: '2026-10-01T10:00:00Z',
        received_at: '2026-10-01T10:00:01Z',
      },
    ]);
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN
    expect(request.request.params.get('sourceTeam')).toBe('T03');
    expect(request.request.params.has('source_team')).toBe(false);
    expect(resource.value()).toEqual([
      {
        eventId: 'evt-1',
        sourceTeam: 'T03',
        topic: 'challenges.events',
        eventType: 'CHALLENGE_COMPLETED',
        producer: 'tema-03-challenges-service',
        occurredAt: '2026-10-01T10:00:00Z',
        receivedAt: '2026-10-01T10:00:01Z',
      },
    ]);
  });
});
