import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService } from '../../../../../core/http';

import { AdminUser } from '../../../data-access/admin-users.model';
import { HistoryAuthorInfo, HistoryUser, ParameterHistoryEntry } from './parameter-history.model';

/** Builds the history endpoint of a parameter, or `undefined` when there is no key yet. */
export function buildHistoryUrl(key: string): string | undefined {
  return key ? `/backoffice/parameters/${encodeURIComponent(key)}/history` : undefined;
}

/**
 * Resolves author identifier to human-readable information (full name, email and tooltip).
 */
export function formatHistoryAuthor(
  changedBy: string | null | undefined,
  userMap?: Map<string, HistoryUser>,
): HistoryAuthorInfo {
  if (!changedBy) {
    return { displayName: 'Sistema', tooltip: 'SYSTEM' };
  }
  if (changedBy === 'SYSTEM' || changedBy === 'SYSTEM_SEED') {
    return { displayName: 'Sistema', tooltip: changedBy };
  }
  const user = userMap?.get(changedBy);
  if (user) {
    return {
      displayName: user.fullName,
      // The directory falls back to the email when a user has no names: show it only once.
      email: user.email !== user.fullName ? user.email : undefined,
      tooltip: changedBy,
    };
  }
  return {
    displayName: changedBy,
    tooltip: changedBy,
  };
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
   */
  usersDirectoryResource(): HttpResourceRef<AdminUser[] | undefined> {
    return this.httpService.resource<AdminUser[]>(() => API.users);
  }
}
