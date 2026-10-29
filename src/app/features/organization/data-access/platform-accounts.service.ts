import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import {
  CreatePlatformAccountRequest,
  CreatedPlatformAccount,
  PlatformAccountPage,
  PlatformAccountsQuery,
} from './access-admin.models';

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
