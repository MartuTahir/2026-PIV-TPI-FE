import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../../core/http';
import { PaginatedResponse } from '../../../../../core/models';

import { IngestionEvent } from './ingestion-event.model';

/**
 * Data-access service for the ingestion monitor (Slice 6, HU08).
 *
 * NOTE: no `reporting` read endpoint exists on the Backoffice backend yet
 * (verified against `tpi-backoffice` on 2026-09-21: the Kafka consumers for
 * `courses.lifecycle`/`challenges.results` exist, but
 * `reporting/controllers/` has no REST controller). The path below is a
 * tentative guess following the Gateway prefix convention documented for
 * Tema 12 (`/api/reports/**`) — confirm with Backend before treating it as
 * final.
 */
@Injectable({ providedIn: 'root' })
export class IngestionMonitorService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query for every event observed by the ingestion consumers.
   * Typed as `PaginatedResponse<IngestionEvent>` per the collection-endpoint
   * convention (`AGENTS.md` §4) even though the real endpoint doesn't exist
   * yet — adjust once the actual contract (paginated or not) is confirmed.
   */
  readonly events = this.httpService.resource<PaginatedResponse<IngestionEvent>>(
    () => '/reports/ingestion/events',
  );
}
