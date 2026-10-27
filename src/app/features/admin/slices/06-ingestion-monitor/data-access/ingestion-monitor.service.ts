import { Injectable, inject } from '@angular/core';
import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';

import { HttpGenericService, skipErrorToast } from '../../../../../core/http';

import {
  INGESTION_EVENTS_LIMIT,
  IngestedEvent,
  SourceIngestionStats,
} from './ingestion-event.model';

/**
 * Data-access service for the ingestion monitor (S7, HU08/HU10).
 *
 * Both endpoints return a plain JSON array (no `ApiResponse` envelope).
 * Resources must be created from an injection context (e.g. a component
 * field initializer).
 */
@Injectable({ providedIn: 'root' })
export class IngestionMonitorService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query for the per-source counters and freshness. Read in the background by the
   * Backoffice counters and the overview, and by the monitor, which show a failure themselves:
   * it raises no global toast.
   */
  freshnessResource(): HttpResourceRef<SourceIngestionStats[] | undefined> {
    return this.httpService.resource<SourceIngestionStats[]>(() => ({
      url: '/backoffice/reports/health/freshness',
      context: skipErrorToast(),
    }));
  }

  /**
   * Reactive query for the latest ingested events. Re-fetches whenever
   * `sourceTeam` changes; an empty value requests nothing (the overview shows no events).
   */
  eventsResource(sourceTeam: () => string): HttpResourceRef<IngestedEvent[] | undefined> {
    return this.httpService.resource<IngestedEvent[]>((): HttpResourceRequest | undefined =>
      buildEventsRequest(sourceTeam()),
    );
  }
}

/**
 * Builds the request for `GET /backoffice/reports/ingestion/events`; no source, no request. The
 * monitor shows a failure in its own callout and reads it again every minute, so it raises no
 * global toast.
 */
export function buildEventsRequest(sourceTeam: string): HttpResourceRequest | undefined {
  if (sourceTeam === '') {
    return undefined;
  }
  return {
    url: '/backoffice/reports/ingestion/events',
    params: { limit: INGESTION_EVENTS_LIMIT, sourceTeam },
    context: skipErrorToast(),
  };
}
