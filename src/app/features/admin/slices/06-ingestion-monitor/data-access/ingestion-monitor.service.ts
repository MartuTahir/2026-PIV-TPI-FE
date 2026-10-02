import { Injectable, inject } from '@angular/core';
import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';

import { HttpGenericService } from '../../../../../core/http';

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

  /** Reactive query for the per-source counters and freshness. */
  freshnessResource(): HttpResourceRef<SourceIngestionStats[] | undefined> {
    return this.httpService.resource<SourceIngestionStats[]>(
      () => '/backoffice/reports/health/freshness',
    );
  }

  /**
   * Reactive query for the latest ingested events. Re-fetches whenever
   * `sourceTeam` changes; an empty value requests every source.
   */
  eventsResource(sourceTeam: () => string): HttpResourceRef<IngestedEvent[] | undefined> {
    return this.httpService.resource<IngestedEvent[]>((): HttpResourceRequest =>
      buildEventsRequest(sourceTeam()),
    );
  }
}

/** Builds the request for `GET /backoffice/reports/ingestion/events`, omitting an empty `sourceTeam`. */
export function buildEventsRequest(sourceTeam: string): HttpResourceRequest {
  const params: Record<string, string | number> = { limit: INGESTION_EVENTS_LIMIT };
  if (sourceTeam !== '') {
    params['sourceTeam'] = sourceTeam;
  }
  return { url: '/backoffice/reports/ingestion/events', params };
}
