import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../../core/http';

import { ParameterHistoryEntry } from './parameter-history.model';

/** Builds the history endpoint of a parameter, or `undefined` when there is no key yet. */
export function buildHistoryUrl(key: string): string | undefined {
  return key ? `/administration/parameters/${encodeURIComponent(key)}/history` : undefined;
}

/**
 * Data-access service for the change history of a parameter (Slice 04, HU01).
 *
 * The endpoint returns a plain JSON array (no `ApiResponse` envelope).
 * Resources must be created from an injection context.
 */
@Injectable({ providedIn: 'root' })
export class ParameterHistoryService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query for the history of a parameter. Re-fetches whenever `key`
   * changes and stays idle while it is empty.
   */
  historyResource(key: () => string): HttpResourceRef<ParameterHistoryEntry[] | undefined> {
    return this.httpService.resource<ParameterHistoryEntry[]>(() => buildHistoryUrl(key()));
  }
}
