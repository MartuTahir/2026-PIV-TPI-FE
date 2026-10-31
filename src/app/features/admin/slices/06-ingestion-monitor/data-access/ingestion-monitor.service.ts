import { Injectable, inject } from '@angular/core';
import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';

import { HttpGenericService, skipErrorToast } from '../../../../../core/http';

import { IngestedEvent, SourceIngestionStats } from './ingestion-event.model';
import {
  INGESTION_PAGE_SIZE,
  IngestedEventDetail,
  IngestionFailure,
  IngestionFailureFilters,
  IngestionHistoryFilters,
  IngestionOverview,
  IngestionPage,
} from './ingestion-monitor.model';

/** Base path of the ingestion monitor endpoints. */
const BASE = '/backoffice/reports/ingestion';

/**
 * Data-access service for the ingestion monitor (S7, HU08/HU10; period, failures and history since
 * backend V57). Resources must be created from an injection context (e.g. a component field
 * initializer). Every request is a function of signals: when one changes, the resource asks again.
 */
@Injectable({ providedIn: 'root' })
export class IngestionMonitorService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query for the per-source counters and freshness (plain array). The admin home and the
   * teacher panel read it; the monitor itself reads the overview of a period.
   */
  freshnessResource(): HttpResourceRef<SourceIngestionStats[] | undefined> {
    return this.httpService.resource<SourceIngestionStats[]>(() => ({
      url: '/backoffice/reports/health/freshness',
      context: skipErrorToast(),
    }));
  }

  /** Summary and per-source state of the period that starts at `from()` and ends now. */
  overviewResource(from: () => string): HttpResourceRef<IngestionOverview | undefined> {
    return this.httpService.resource<IngestionOverview>(() => buildOverviewRequest(from()));
  }

  /** One page of the failures of the period, with its filters. */
  failuresResource(
    query: () => PagedQuery<IngestionFailureFilters>,
  ): HttpResourceRef<IngestionPage<IngestionFailure> | undefined> {
    return this.httpService.resource<IngestionPage<IngestionFailure>>(() =>
      buildFailuresRequest(query()),
    );
  }

  /** One page of the accepted events of the period, with its filters and order. */
  historyResource(
    query: () => PagedQuery<IngestionHistoryFilters>,
  ): HttpResourceRef<IngestionPage<IngestedEvent> | undefined> {
    return this.httpService.resource<IngestionPage<IngestedEvent>>(() =>
      buildHistoryRequest(query()),
    );
  }

  /** One accepted event with its earlier failures; an empty id requests nothing. */
  eventDetailResource(id: () => string): HttpResourceRef<IngestedEventDetail | undefined> {
    return this.httpService.resource<IngestedEventDetail>(() => {
      const current = id();
      return current === '' ? undefined : `${BASE}/history/${encodeURIComponent(current)}`;
    });
  }
}

/**
 * A query of a list: the window of the period, the zero-based page and the filters. `to` is sent so
 * the pages of one list read the same window.
 */
export interface PagedQuery<F> {
  from: string;
  to: string;
  page: number;
  filters: F;
}

/** Builds `GET /ingestion/overview`: the end of the period is the backend's now. */
export function buildOverviewRequest(from: string): HttpResourceRequest {
  return { url: `${BASE}/overview`, params: { from } };
}

/** Builds `GET /ingestion/failures`; an empty filter is not sent, so it means "any". */
export function buildFailuresRequest(
  query: PagedQuery<IngestionFailureFilters>,
): HttpResourceRequest {
  return {
    url: `${BASE}/failures`,
    params: withoutEmpty({
      from: query.from,
      to: query.to,
      page: query.page,
      size: INGESTION_PAGE_SIZE,
      sourceTeam: query.filters.sourceTeam,
      status: query.filters.status,
      stage: query.filters.stage,
    }),
  };
}

/** Builds `GET /ingestion/history`; an empty filter is not sent, so it means "any". */
export function buildHistoryRequest(
  query: PagedQuery<IngestionHistoryFilters>,
): HttpResourceRequest {
  return {
    url: `${BASE}/history`,
    params: withoutEmpty({
      from: query.from,
      to: query.to,
      page: query.page,
      size: INGESTION_PAGE_SIZE,
      sourceTeam: query.filters.sourceTeam,
      eventType: query.filters.eventType,
      order: query.filters.order,
    }),
  };
}

function withoutEmpty(params: Record<string, string | number>): Record<string, string | number> {
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value !== ''));
}
