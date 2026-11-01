import { HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import {
  CreatePlatformAccountRequest,
  CreatedPlatformAccount,
  PlatformAccountPage,
  PlatformAccountsQuery,
} from './access-admin.models';
import { readAllItems } from './read-all-items';

/** Rows asked per request when the whole directory is read. */
const READ_SIZE = 100;

/** Users API for platform account invitations, pagination and lifecycle changes. */
@Injectable({ providedIn: 'root' })
export class PlatformAccountsService {
  private readonly http = inject(HttpGenericService);

  page(
    query: () => PlatformAccountsQuery | undefined,
  ): HttpResourceRef<PlatformAccountPage | undefined> {
    return this.http.resource(() => {
      const value = query();
      return value ? `${API.platformAccounts}?page=${value.page}&size=${value.size}` : undefined;
    });
  }

  /** Every account, read page by page: the API filters nothing, so the screen searches the set. */
  all(enabled: () => boolean): ResourceRef<PlatformAccountPage | undefined> {
    return rxResource({
      params: () => (enabled() ? true : undefined),
      stream: () =>
        readAllItems<PlatformAccountPage['items'][number]>(page =>
          this.http.get<PlatformAccountPage>(
            `${API.platformAccounts}?page=${page}&size=${READ_SIZE}`,
          ),
        ),
    });
  }

  create(body: CreatePlatformAccountRequest): Observable<CreatedPlatformAccount> {
    return this.http.post<CreatedPlatformAccount, CreatePlatformAccountRequest>(
      API.platformAccounts,
      body,
    );
  }

  suspend(id: string): Observable<void> {
    return this.http.post<void>(API.suspendPlatformAccount(id), {});
  }

  reactivate(id: string): Observable<void> {
    return this.http.post<void>(API.reactivatePlatformAccount(id), {});
  }
}
