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
import { SKIP_ERROR_TOAST } from '../../../../../core/http';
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

    // THEN: the screens that read it show a failure themselves, so no global toast repeats it
    const request = httpService.capturedRequestFns[0]() as HttpResourceRequest;
    expect(request.url).toBe('/backoffice/reports/health/freshness');
    expect(request.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('eventsResource_emptySourceTeam_requestsNothing', () => {
    // GIVEN / WHEN
    service.eventsResource(() => '');

    // THEN
    expect(httpService.capturedRequestFns[0]()).toBeUndefined();
  });

  it('eventsResource_sourceTeamChanges_requestReflectsCurrentValue', () => {
    // GIVEN
    const sourceTeam = signal('T02');
    service.eventsResource(() => sourceTeam());

    // WHEN
    sourceTeam.set('T03');

    // THEN
    const request = httpService.capturedRequestFns[0]() as HttpResourceRequest;
    expect(request.url).toBe('/backoffice/reports/ingestion/events');
    expect(request.params).toEqual({ limit: 50, sourceTeam: 'T03' });
  });
});

describe('buildEventsRequest', () => {
  it('buildEventsRequest_sourceTeamGiven_includesSourceTeamParam', () => {
    // GIVEN / WHEN
    const request = buildEventsRequest('T02');

    // THEN
    expect(request?.params).toEqual({ limit: 50, sourceTeam: 'T02' });
    // The monitor shows a failure in its own callout.
    expect(request?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('buildEventsRequest_emptySourceTeam_returnsNoRequest', () => {
    // GIVEN / WHEN
    const request = buildEventsRequest('');

    // THEN
    expect(request).toBeUndefined();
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

  it('freshnessResource_healthFieldsInSnakeCase_readsThemAsCamelCase', async () => {
    // GIVEN the response S3-18 sends: ratio with four decimals, hour count and semaphore
    const service = TestBed.inject(IngestionMonitorService);
    const resource = TestBed.runInInjectionContext(() => service.freshnessResource());
    TestBed.tick();

    // WHEN
    httpTesting.expectOne('/api/backoffice/reports/health/freshness').flush([
      {
        source_team: 'T03',
        last_event_at: '2026-10-17T14:58:00Z',
        events_processed: 8,
        duplicates_discarded: 1,
        dead_lettered: 2,
        stale: false,
        minutes_since_last_event: 2,
        threshold_minutes: 15,
        events_last_hour: 8,
        error_ratio: 0.2,
        health_status: 'DEGRADED',
      },
    ]);
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN the three fields of S3-18 reach the model under their camelCase names
    const source = resource.value()?.[0];
    expect(source?.eventsLastHour).toBe(8);
    expect(source?.errorRatio).toBe(0.2);
    expect(source?.healthStatus).toBe('DEGRADED');
  });

  it('freshnessResource_sourceThatNeverPublished_keepsNullsAndStaleStatus', async () => {
    // GIVEN a source with a counter row but no event yet
    const service = TestBed.inject(IngestionMonitorService);
    const resource = TestBed.runInInjectionContext(() => service.freshnessResource());
    TestBed.tick();

    // WHEN
    httpTesting.expectOne('/api/backoffice/reports/health/freshness').flush([
      {
        source_team: 'T09',
        last_event_at: null,
        events_processed: 0,
        duplicates_discarded: 0,
        dead_lettered: 0,
        stale: true,
        minutes_since_last_event: null,
        threshold_minutes: 15,
        events_last_hour: 0,
        error_ratio: 0,
        health_status: 'STALE',
      },
    ]);
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN the nulls stay null (the card shows "Sin eventos") and the zero ratio is not lost
    const source = resource.value()?.[0];
    expect(source?.lastEventAt).toBeNull();
    expect(source?.minutesSinceLastEvent).toBeNull();
    expect(source?.eventsLastHour).toBe(0);
    expect(source?.errorRatio).toBe(0);
    expect(source?.healthStatus).toBe('STALE');
  });

  it('freshnessResource_backendWithoutHealthFields_leavesThemUndefined', async () => {
    // GIVEN a backend from before S3-18, which the model still has to tolerate
    const service = TestBed.inject(IngestionMonitorService);
    const resource = TestBed.runInInjectionContext(() => service.freshnessResource());
    TestBed.tick();

    // WHEN
    httpTesting.expectOne('/api/backoffice/reports/health/freshness').flush([
      {
        source_team: 'T02',
        last_event_at: '2026-10-01T10:00:00Z',
        events_processed: 3,
        duplicates_discarded: 0,
        dead_lettered: 0,
        stale: false,
        minutes_since_last_event: 1,
        threshold_minutes: 15,
      },
    ]);
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN
    const source = resource.value()?.[0];
    expect(source?.eventsLastHour).toBeUndefined();
    expect(source?.errorRatio).toBeUndefined();
    expect(source?.healthStatus).toBeUndefined();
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
