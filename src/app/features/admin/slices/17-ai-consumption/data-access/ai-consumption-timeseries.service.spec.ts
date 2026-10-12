import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Injector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { TimeseriesQuery } from './ai-consumption-timeseries.models';
import {
  AiConsumptionTimeseriesService,
  TIMESERIES_ENDPOINT,
  toTimeseriesParams,
} from './ai-consumption-timeseries.service';

const QUERY: TimeseriesQuery = {
  granularity: 'week',
  domain: null,
  from: '2026-08-01',
  to: '2026-10-12',
  includeNonAi: false,
};

describe('toTimeseriesParams', () => {
  it('always sends the granularity and the range, in snake_case', () => {
    expect(toTimeseriesParams(QUERY)).toEqual({
      granularity: 'week',
      from: '2026-08-01',
      to: '2026-10-12',
      include_non_ai: 'false',
    });
  });

  it('leaves the domain out when the screen shows every domain', () => {
    expect(toTimeseriesParams(QUERY)).not.toHaveProperty('domain');
  });

  it('sends the domain when one is chosen', () => {
    expect(toTimeseriesParams({ ...QUERY, domain: 'tutor', includeNonAi: true })).toEqual(
      expect.objectContaining({ domain: 'tutor', include_non_ai: 'true' }),
    );
  });
});

describe('AiConsumptionTimeseriesService', () => {
  let http: HttpTestingController;
  let service: AiConsumptionTimeseriesService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(AiConsumptionTimeseriesService);
  });

  afterEach(() => http.verify());

  it('asks llm-service through the API base, with the filters as query params', () => {
    runInInjectionContext(TestBed.inject(Injector), () => service.timeseriesResource(() => QUERY));
    TestBed.tick();

    const request = http.expectOne(req => req.url === `/api${TIMESERIES_ENDPOINT}`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('granularity')).toBe('week');
    expect(request.request.params.get('include_non_ai')).toBe('false');
    expect(request.request.params.has('domain')).toBe(false);
    request.flush({ points: [] });
  });

  it('sends no request while there is no valid query', () => {
    const query = signal<TimeseriesQuery | undefined>(undefined);
    runInInjectionContext(TestBed.inject(Injector), () => service.timeseriesResource(query));
    TestBed.tick();

    http.expectNone(req => req.url.includes(TIMESERIES_ENDPOINT));
  });
});
