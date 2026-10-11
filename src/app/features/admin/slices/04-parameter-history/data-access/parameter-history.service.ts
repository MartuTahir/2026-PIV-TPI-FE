import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { API } from '../../../../../core/config/api.config';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { HttpGenericService } from '../../../../../core/http';

import { AdminUser } from '../../../data-access/admin-users.model';
import { ParameterHistoryEntry } from './parameter-history.model';

/** Builds the history endpoint of a parameter, or `undefined` when there is no key yet. */
export function buildHistoryUrl(key: string): string | undefined {
  return key ? `/backoffice/parameters/${encodeURIComponent(key)}/history` : undefined;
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

  /**
   * Users directory of T01, to resolve authors' names and emails for history entries.
   * It is optional: when it fails, the history keeps showing the author identifiers and
   * no global toast is raised for it.
   */
  /** @param enabled when it returns false nothing is requested (e.g. while no history is open). */
  usersDirectoryResource(
    enabled: () => boolean = () => true,
  ): HttpResourceRef<AdminUser[] | undefined> {
    return this.httpService.resource<AdminUser[]>(() =>
      enabled()
        ? { url: API.users, context: new HttpContext().set(SKIP_ERROR_TOAST, true) }
        : undefined,
    );
  }
}
