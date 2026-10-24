import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import type { ApiResponse } from '../../../../core/models/api-response.model';
import { InventoryDataPort } from './inventory-data.port';
import { InventoryApiError, inventoryErrorKindFor } from './inventory-error';
import type { InventoryItemView, InventoryView } from './inventory.models';

// Re-exported so the adapter's consumers keep a single import site for its failures.
export { InventoryApiError, type InventoryErrorKind } from './inventory-error';

/** Problem/error details returned by the backend (RFC 9457-like). */
interface Problem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string | null;
}

/**
 * Classifies a failure by HTTP status alone.
 *
 * The backend builds its ProblemDetail with `ProblemDetail.forStatus(...)`, which leaves
 * `type` at `about:blank`; only the message resolver would have produced
 * `error.<code>`. So the `type` URI carries no code and cannot be parsed for one.
 * The status is the only stable signal the FE can rely on.
 */

/** `ApiResponse<T>` envelope shared with the other HTTP adapters (see `http-roadmap.adapter.ts`). */
function isApiResponse(value: unknown): value is ApiResponse<unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const obj = value as Record<string, unknown>;
  return 'data' in obj && 'success' in obj && 'timestamp' in obj;
}

function extractProblem(error: unknown): Problem | null {
  if (typeof error !== 'object' || error === null) return null;
  const obj = error as Record<string, unknown>;
  if (typeof obj['type'] === 'string' || typeof obj['title'] === 'string') {
    return obj;
  }
  return null;
}

/**
 * Read-only adapter for the Accounting inventory (HU-40, T-40.3).
 *
 * Single call: `GET /api/roadmap/courses/{courseId}/inventory`. `ApiEnvelopeAdvice`
 * wraps the record in the standard `{ data, message, success, timestamp }` envelope,
 * the same one every other backend endpoint answers with, so the adapter unwraps
 * `data` first (the same way `HttpRoadmapAdapter` does).
 */
@Injectable()
export class HttpInventoryAdapter extends InventoryDataPort {
  private readonly http = inject(HttpClient);

  getInventory(courseId: string): Observable<InventoryView> {
    const url = `/api/roadmap/courses/${encodeURIComponent(courseId)}/inventory`;
    return this.http.get<unknown>(url).pipe(
      map(body => mapToInventoryView(body, courseId)),
      catchError((error: unknown) => toInventoryApiError(error)),
    );
  }
}

function mapToInventoryView(body: unknown, courseId: string): InventoryView {
  const raw = isApiResponse(body) ? body.data : body;
  const view = raw as InventoryView;
  const items: readonly InventoryItemView[] = (view.items ?? []).map(item => ({
    itemInstanceId: item.itemInstanceId,
    catalogItemId: item.catalogItemId,
    itemName: item.itemName,
    itemType: item.itemType,
    itemEffect: item.itemEffect,
    applicableChallengeScope: item.applicableChallengeScope,
    status: item.status,
    maxCharges: item.maxCharges,
    remainingUses: item.remainingUses,
  }));

  return {
    courseId: view.courseId ?? courseId,
    studentId: view.studentId,
    currentLives: view.currentLives,
    reservedLives: view.reservedLives,
    freeLives: view.freeLives,
    availableBalance: view.availableBalance,
    items,
    stale: view.stale,
    retrievedAt: view.retrievedAt,
    notice: view.notice,
  };
}

function toInventoryApiError(error: unknown): Observable<never> {
  if (error instanceof HttpErrorResponse) {
    const problem = extractProblem(error.error);
    const message = problem?.detail ?? problem?.title ?? error.message;
    return throwError(
      () => new InventoryApiError(message, error.status, inventoryErrorKindFor(error.status)),
    );
  }
  return throwError(() => new InventoryApiError('Unknown inventory failure', 0, 'unknown'));
}
