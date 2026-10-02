import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';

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
