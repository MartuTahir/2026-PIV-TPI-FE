import { Injectable, inject } from '@angular/core';
import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';

import { HttpGenericService } from '../../../../../core/http';

import { AUDIT_PAGE_SIZE, AuditPage, AuditQuery } from './admin-audit.models';

/**
 * Backoffice endpoint of the administrative audit history (PR BE #37).
 * Relative to `environment.apiUrl`: `HttpGenericService` resolves it to
 * `/api/backoffice/audit`, the Gateway route of backoffice-service.
 */
export const AUDIT_URL = '/backoffice/audit';

/** A `datetime-local` value has minute precision: `to` covers its whole minute. */
const LAST_MILLISECOND_OF_MINUTE = 59_999;

/**
 * Data-access service of the administrative audit screen (S2, HU03).
 *
 * The endpoint returns `{ items, total, nextOffset }` without an `ApiResponse`
 * envelope. The resource must be created from an injection context, e.g. a
 * component field initializer.
 */
@Injectable({ providedIn: 'root' })
export class AdminAuditService {
  private readonly httpService = inject(HttpGenericService);

  /** Reactive query of one page; re-fetches whenever the filters or the offset change. */
  auditResource(query: () => AuditQuery): HttpResourceRef<AuditPage | undefined> {
    return this.httpService.resource<AuditPage>((): HttpResourceRequest =>
      buildAuditRequest(query()),
    );
  }
}

/**
 * Builds the request for `GET /backoffice/audit`: empty filters are omitted
 * and local dates are sent as ISO-8601 instants in UTC, as the backend expects.
 */
export function buildAuditRequest({ filters, offset }: AuditQuery): HttpResourceRequest {
  const params: Record<string, string | number> = { limit: AUDIT_PAGE_SIZE, offset };
  addText(params, 'resource', filters.resource);
  addText(params, 'actorId', filters.actorId);
  addText(params, 'eventType', filters.eventType);
  addInstant(params, 'from', toIsoInstant(filters.from));
  // "Hasta 23:59" means the whole minute: without this, events between
  // 23:59:00.001 and 23:59:59.999 were silently left out.
  addInstant(params, 'to', toIsoInstant(filters.to, true));
  return { url: AUDIT_URL, params };
}

/**
 * Converts a `datetime-local` value (local time) into an ISO-8601 UTC instant.
 * With `endOfMinute`, it returns the last millisecond of that minute, so an
 * upper bound includes the whole minute the ADMIN picked.
 * Returns `null` for an empty or unparseable value.
 */
export function toIsoInstant(localDateTime: string, endOfMinute = false): string | null {
  if (localDateTime.trim() === '') {
    return null;
  }
  const date = new Date(localDateTime);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  if (endOfMinute) {
    date.setSeconds(0, 0);
    date.setTime(date.getTime() + LAST_MILLISECOND_OF_MINUTE);
  }
  return date.toISOString();
}

function addText(params: Record<string, string | number>, name: string, value: string): void {
  const trimmed = value.trim();
  if (trimmed !== '') {
    params[name] = trimmed;
  }
}

function addInstant(
  params: Record<string, string | number>,
  name: string,
  instant: string | null,
): void {
  if (instant !== null) {
    params[name] = instant;
  }
}
