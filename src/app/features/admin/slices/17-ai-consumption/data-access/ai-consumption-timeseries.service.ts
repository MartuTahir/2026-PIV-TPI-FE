import { Injectable, inject } from '@angular/core';
import { HttpResourceRef } from '@angular/common/http';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';

import { TimeseriesQuery, TimeseriesResponse } from './ai-consumption-timeseries.models';

/** Path of the timeseries endpoint of llm-service, relative to `environment.apiUrl`. */
export const TIMESERIES_ENDPOINT = '/llm/admin/consumption/timeseries';

/**
 * Builds the query params of the timeseries request. They go in snake_case because
 * `caseConverterInterceptor` only converts bodies. `granularity` is mandatory and always sent;
 * `domain` is left out when the screen shows every domain.
 *
 * @param query Filters chosen on the screen.
 * @returns The query params, ready for `HttpResourceRequest.params`.
 */
export function toTimeseriesParams(query: TimeseriesQuery): Record<string, string> {
  const params: Record<string, string> = {
    granularity: query.granularity,
    from: query.from,
    to: query.to,
    include_non_ai: String(query.includeNonAi),
  };
  if (query.domain) {
    params['domain'] = query.domain;
  }
  return params;
}

// TODO(ai-consumption-base): move this query into the shared AI consumption service of the slice
// base (prompt 0) when it lands; the page only needs `timeseriesResource`.
/** Reads the evolution of the AI consumption from llm-service (Tema 07), through the Gateway. */
@Injectable({ providedIn: 'root' })
export class AiConsumptionTimeseriesService {
  private readonly http = inject(HttpGenericService);

  /**
   * Reactive timeseries query: it fetches again whenever the filters returned by `query` change.
   *
   * @param query Current filters, or `undefined` to send no request (for example, an invalid range).
   * @returns The resource of the timeseries.
   */
  timeseriesResource(
    query: () => TimeseriesQuery | undefined,
  ): HttpResourceRef<TimeseriesResponse | undefined> {
    return this.http.resource<TimeseriesResponse>(() => {
      const current = query();
      return current
        ? { url: TIMESERIES_ENDPOINT, params: toTimeseriesParams(current) }
        : undefined;
    });
  }
}
