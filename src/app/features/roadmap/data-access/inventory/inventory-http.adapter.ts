import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, type ResourceRef } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { skipErrorToast } from '../../../../core/http/http-context-tokens';
import { HttpGenericService } from '../../../../core/http/http-generic.service';
import type { ApiResponse } from '../../../../core/models/api-response.model';
import { ApiError } from '../../../../core/models/problem-details.model';
import { InventoryDataPort } from './inventory-data.port';
import { InventoryApiError, inventoryErrorKindFor } from './inventory-error';
import type { InventoryItemView, InventoryView } from './inventory.models';

// Re-exported so the adapter's consumers keep a single import site for its failures.
export { InventoryApiError, type InventoryErrorKind } from './inventory-error';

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
  private readonly http = inject(HttpGenericService);

  /** Quiet on failure: the inventory page shows a failed read as its own error callout. */
  override inventoryResource(
    courseId: () => string | undefined,
  ): ResourceRef<InventoryView | undefined> {
    return this.http.resource<InventoryView>(
      () => {
        const id = courseId();
        if (!id) return undefined;
        return {
          url: `/api/roadmap/courses/${encodeURIComponent(id)}/inventory`,
          context: skipErrorToast(),
        };
      },
      { parse: body => mapToInventoryView(body, courseId() ?? '') },
    );
  }

  getInventory(courseId: string): Observable<InventoryView> {
    const url = `/api/roadmap/courses/${encodeURIComponent(courseId)}/inventory`;
    // Like the resource above: the inventory page shows a failed read in its own callout.
    return this.http.get<unknown>(url, { context: skipErrorToast() }).pipe(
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
    ...(typeof item.usableInExams === 'boolean' ? { usableInExams: item.usableInExams } : {}),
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
  const status =
    error instanceof HttpErrorResponse
      ? error.status
      : error instanceof ApiError
        ? error.problem.status
        : 0;
  return throwError(
    () =>
      new InventoryApiError('Inventory could not be loaded', status, inventoryErrorKindFor(status)),
  );
}
