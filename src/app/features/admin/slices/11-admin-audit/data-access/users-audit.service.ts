import { Injectable, inject } from '@angular/core';
import { HttpContext, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';

import { Observable, map, of } from 'rxjs';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { skipCaseConversion } from '../../../../../core/interceptors/case-converter.interceptor';

import { toIsoInstant } from './admin-audit.service';
import {
  AuditPerson,
  PEOPLE_SEARCH_SIZE,
  USERS_AUDIT_PAGE_SIZE,
  UserAuditEntry,
  UserAuditPage,
  UserAuditQuery,
  UsersAuditParams,
} from './users-audit.models';
import { toUserAuditPage } from './users-audit.view';

/** One minute: the `datetime-local` precision the ADMIN picks the upper bound with. */
const ONE_MINUTE_MS = 60_000;

/**
 * Data-access of the users and access history: `GET /api/users/admin/audit` of users-service
 * (ADMIN only, with the session cookie). users-service merges every audited table into one log,
 * newest first, and counts the matches across every page, so this tab pages and filters on the
 * server like the parameters one.
 *
 * Both reads skip the case converter: `snapshot` holds stored columns (`first_names`,
 * `account_status`) that the screen names through the dictionary, and `toUserAuditPage` maps the
 * structural wire names one by one. They skip the global toast too: the tab tells the failure.
 */
@Injectable({ providedIn: 'root' })
export class UsersAuditService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query of one page; re-fetches whenever the query changes. Without a query it asks
   * nothing. Must be created from an injection context.
   */
  usersAuditResource(
    query: () => UserAuditQuery | undefined,
  ): HttpResourceRef<UserAuditPage | undefined> {
    return this.httpService.resource<UserAuditPage>(
      (): HttpResourceRequest | undefined => {
        const current = query();
        return current
          ? {
              url: API.usersAdminAudit,
              // Spread: an interface is not assignable to the index signature of `params`.
              params: { ...buildUsersAuditParams(current) },
              context: context(),
            }
          : undefined;
      },
      { parse: toUserAuditPage },
    );
  }

  /**
   * Active accounts whose names, email or file number match a text (`GET /api/users?q=`, ADMIN
   * directory), to filter the history by a person. Accounts that were removed are not found.
   *
   * @param text what the ADMIN typed
   */
  searchPeople(text: string): Observable<AuditPerson[]> {
    return this.httpService
      .get<{ items?: DirectoryItem[] | null }>(API.users, {
        params: { q: text.trim(), page: 0, size: PEOPLE_SEARCH_SIZE },
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(
        map(page =>
          (page.items ?? [])
            .filter((item): item is DirectoryItem & { id: string } => typeof item.id === 'string')
            .map(item => ({
              id: item.id,
              name: `${item.firstNames ?? ''} ${item.lastNames ?? ''}`.trim(),
              email: item.email ?? null,
              legajo: item.legajo ?? null,
            })),
        ),
      );
  }

  /**
   * The state the record had right before an entry: the newest state of the same record written
   * before it (`to` is exclusive in users-service). A creation has none, and asks nothing.
   *
   * @param entry audit entry whose previous state is wanted
   * @returns the previous state, or null when there is none
   */
  previousState(entry: UserAuditEntry): Observable<UserAuditEntry | null> {
    if (entry.changedFields === null || entry.entityId === null || entry.changedAt === '') {
      return of(null);
    }
    const params: UsersAuditParams = {
      entity: entry.entityType,
      entity_id: entry.entityId,
      to: entry.changedAt,
      page: 0,
      size: 1,
    };
    return this.httpService
      .get<unknown>(API.usersAdminAudit, { params: { ...params }, context: context() })
      .pipe(map(body => toUserAuditPage(body).items[0] ?? null));
  }
}

/** One row of the users directory, as the case converter leaves it. */
interface DirectoryItem {
  id?: string;
  firstNames?: string | null;
  lastNames?: string | null;
  email?: string | null;
  legajo?: string | null;
}

/**
 * Query parameters of one page: empty filters are left out, the kinds travel comma-separated and
 * the local bounds as ISO-8601 instants. users-service reads `to` as exclusive, so the upper bound
 * is the start of the minute after the one the ADMIN picked: that whole minute is included.
 *
 * @param query kinds, period and page of the request
 */
export function buildUsersAuditParams(query: UserAuditQuery): UsersAuditParams {
  const params: UsersAuditParams = { page: query.page, size: USERS_AUDIT_PAGE_SIZE };
  if (query.kinds.length > 0) {
    params.entity = query.kinds.join(',');
  }
  if (query.actor) {
    params.actor = query.actor;
  }
  if (query.account) {
    params.entity_id = query.account;
  }
  const from = toIsoInstant(query.from);
  if (from !== null) {
    params.from = from;
  }
  const to = toIsoInstant(query.to);
  if (to !== null) {
    params.to = new Date(new Date(to).getTime() + ONE_MINUTE_MS).toISOString();
  }
  return params;
}

function context(): HttpContext {
  return skipCaseConversion().set(SKIP_ERROR_TOAST, true);
}
