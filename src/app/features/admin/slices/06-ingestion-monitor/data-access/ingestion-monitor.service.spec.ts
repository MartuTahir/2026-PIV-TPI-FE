import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { SKIP_ERROR_TOAST } from '../../../../../core/http';
import { HttpGenericService } from '../../../../../core/http/http-generic.service';

import { INGESTION_PAGE_SIZE } from './ingestion-monitor.model';
import {
  buildFailuresRequest,
  buildHistoryRequest,
  buildOverviewRequest,
  IngestionMonitorService,
} from './ingestion-monitor.service';

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }
}

const FROM = '2026-10-27T12:00:00.000Z';
const TO = '2026-10-28T12:00:00.000Z';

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

  it('overviewResource_periodMoves_requestFollowsTheCurrentStart', () => {
    // GIVEN
    const from = signal(FROM);
    service.overviewResource(() => from());

    // WHEN
    from.set('2026-10-27T12:00:10.000Z');

    // THEN
    expect(httpService.capturedRequestFns[0]()).toEqual({
      url: '/backoffice/reports/ingestion/overview',
      params: { from: '2026-10-27T12:00:10.000Z' },
    });
  });

  it('eventDetailResource_emptyId_requestsNothing', () => {
    // GIVEN / WHEN
    service.eventDetailResource(() => '');

    // THEN
    expect(httpService.capturedRequestFns[0]()).toBeUndefined();
  });

  it('eventDetailResource_id_requestsTheEventByItsRow', () => {
    // GIVEN / WHEN
    service.eventDetailResource(() => 'a1b2');

    // THEN
    expect(httpService.capturedRequestFns[0]()).toBe('/backoffice/reports/ingestion/history/a1b2');
  });
});

describe('buildOverviewRequest', () => {
  it('sends only the start: the backend ends the period at its now', () => {
    expect(buildOverviewRequest(FROM)).toEqual({
      url: '/backoffice/reports/ingestion/overview',
      params: { from: FROM },
    });
  });
});

describe('buildFailuresRequest', () => {
  it('leaves out every empty filter, so it means "any"', () => {
    // WHEN
    const request = buildFailuresRequest({
      from: FROM,
      to: TO,
      page: 0,
      filters: { sourceTeam: '', status: '', stage: '' },
    });

    // THEN
    expect(request).toEqual({
      url: '/backoffice/reports/ingestion/failures',
      params: { from: FROM, to: TO, page: 0, size: INGESTION_PAGE_SIZE },
    });
  });

  it('sends the filters in camelCase, as every query parameter', () => {
    // WHEN
    const request = buildFailuresRequest({
      from: FROM,
      to: TO,
      page: 2,
      filters: { sourceTeam: 'T03', status: 'FAILED', stage: 'PAYLOAD' },
    });

    // THEN
    expect(request.params).toEqual({
      from: FROM,
      to: TO,
      page: 2,
      size: INGESTION_PAGE_SIZE,
      sourceTeam: 'T03',
      status: 'FAILED',
      stage: 'PAYLOAD',
    });
  });
});

describe('buildHistoryRequest', () => {
  it('sends the type, the text and the order of the history', () => {
    // WHEN
    const request = buildHistoryRequest({
      from: FROM,
      to: TO,
      page: 1,
      filters: { sourceTeam: 'T02', eventType: 'COURSE_CREATED', order: 'ASC' },
    });

    // THEN
    expect(request).toEqual({
      url: '/backoffice/reports/ingestion/history',
      params: {
        from: FROM,
        to: TO,
        page: 1,
        size: INGESTION_PAGE_SIZE,
        sourceTeam: 'T02',
        eventType: 'COURSE_CREATED',
        order: 'ASC',
      },
    });
  });
});
