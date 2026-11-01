import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { skipErrorToast } from '../../../core/http/http-context-tokens';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import {
  InvitePlatformAccountRequest,
  PlatformAccountInvitation,
  PlatformAccountPage,
  PlatformAccountsQuery,
} from './access-admin.models';
import { readAllItems } from './read-all-items';

/** Rows asked per request when the whole directory is read. */
const READ_SIZE = 100;

/**
 * Options of a request whose failure the screen shows itself, so the global toast is skipped.
 * A new context per request, because the interceptor writes to it.
 */
function quiet(): { context: HttpContext } {
  return { context: skipErrorToast() };
}

/**
 * Users API for platform account invitations, pagination and lifecycle changes. The platform
 * accounts page shows every failure itself (list state, invite and lifecycle messages), so its
 * requests skip the global toast.
 */
@Injectable({ providedIn: 'root' })
export class PlatformAccountsService {
  private readonly http = inject(HttpGenericService);

  page(
    query: () => PlatformAccountsQuery | undefined,
  ): HttpResourceRef<PlatformAccountPage | undefined> {
    return this.http.resource(() => {
      const value = query();
      return value
        ? { url: `${API.platformAccounts}?page=${value.page}&size=${value.size}`, ...quiet() }
        : undefined;
    });
  }

  /**
   * Every account, read page by page: the API filters nothing, so the screen searches the set.
   * `quiet` skips the global toast, for a screen that shows the failure itself.
   */
  all(
    enabled: () => boolean,
    options: { quiet?: boolean } = {},
  ): ResourceRef<PlatformAccountPage | undefined> {
    return rxResource({
      params: () => (enabled() ? true : undefined),
      stream: () =>
        readAllItems<PlatformAccountPage['items'][number]>(page =>
          this.http.get<PlatformAccountPage>(
            `${API.platformAccounts}?page=${page}&size=${READ_SIZE}`,
            options.quiet ? quiet() : undefined,
          ),
        ),
    });
  }

  /** Sends the mail that lets a person register their own platform account. */
  invite(body: InvitePlatformAccountRequest): Observable<PlatformAccountInvitation> {
    return this.http.post<PlatformAccountInvitation, InvitePlatformAccountRequest>(
      API.platformAccountInvitations,
      body,
      quiet(),
    );
  }

  /** Invitations that can still be redeemed, newest first. */
  invitations(
    enabled: () => boolean,
  ): HttpResourceRef<readonly PlatformAccountInvitation[] | undefined> {
    return this.http.resource(() => (enabled() ? API.platformAccountInvitations : undefined));
  }

  resendInvitation(id: string): Observable<void> {
    return this.http.post<void>(API.resendPlatformAccountInvitation(id), {}, quiet());
  }

  revokeInvitation(id: string): Observable<void> {
    return this.http.delete<void>(API.platformAccountInvitation(id), quiet());
  }

  suspend(id: string): Observable<void> {
    return this.http.post<void>(API.suspendPlatformAccount(id), {}, quiet());
  }

  reactivate(id: string): Observable<void> {
    return this.http.post<void>(API.reactivatePlatformAccount(id), {}, quiet());
  }
}
