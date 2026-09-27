import { Injectable, inject } from '@angular/core';
import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';

import { HttpGenericService } from '../../../../../core/http';

import { AUDIT_PAGE_SIZE, AuditPage, AuditQuery } from './admin-audit.models';

/** Backoffice endpoint of the administrative audit history (PR BE #37). */
export const AUDIT_URL = '/backoffice/audit';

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
  addInstant(params, 'from', filters.from);
  addInstant(params, 'to', filters.to);
  return { url: AUDIT_URL, params };
}

/**
 * Converts a `datetime-local` value (local time) into an ISO-8601 UTC instant.
 * Returns `null` for an empty or unparseable value.
 */
export function toIsoInstant(localDateTime: string): string | null {
  if (localDateTime.trim() === '') {
    return null;
  }
  const date = new Date(localDateTime);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function addText(params: Record<string, string | number>, name: string, value: string): void {
  const trimmed = value.trim();
  if (trimmed !== '') {
    params[name] = trimmed;
  }
}

function addInstant(params: Record<string, string | number>, name: string, value: string): void {
  const instant = toIsoInstant(value);
  if (instant !== null) {
    params[name] = instant;
  }
}
