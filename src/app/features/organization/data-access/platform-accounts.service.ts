import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { skipErrorToast } from '../../../core/http/http-context-tokens';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import {
  CreatePlatformAccountRequest,
  CreatedPlatformAccount,
  PlatformAccountPage,
  PlatformAccountsQuery,
} from './access-admin.models';

/**
 * Options of a request whose failure the screen shows itself, so the global toast is skipped.
 * A new context per request, because the interceptor writes to it.
 */
function quiet(): { context: HttpContext } {
  return { context: skipErrorToast() };
}

/**
 * Users API for platform account invitations, pagination and lifecycle changes. Its only screen
 * shows every failure itself (list state, create and lifecycle callouts), so no request toasts.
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

  create(body: CreatePlatformAccountRequest): Observable<CreatedPlatformAccount> {
    return this.http.post<CreatedPlatformAccount, CreatePlatformAccountRequest>(
      API.platformAccounts,
      body,
      quiet(),
    );
  }

  suspend(id: string): Observable<void> {
    return this.http.post<void>(API.suspendPlatformAccount(id), {}, quiet());
  }

  reactivate(id: string): Observable<void> {
    return this.http.post<void>(API.reactivatePlatformAccount(id), {}, quiet());
  }
}
