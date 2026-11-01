import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { skipErrorToast } from '../../../core/http/http-context-tokens';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import {
  CreatePlatformOrganizationRequest,
  PlatformOrganization,
  PlatformOrganizationPage,
  PlatformOrganizationsQuery,
  UpdatePlatformOrganizationBrandingRequest,
} from './platform-organizations.models';
import { UpdateOrganizationEmailDomainsRequest } from './organization-domains.models';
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
 * Users API for platform organization management. The list, create and detail screens show every
 * failure themselves (forbidden, not found, conflict, validation in the form), so no request
 * toasts.
 */
@Injectable({ providedIn: 'root' })
export class PlatformOrganizationsService {
  private readonly http = inject(HttpGenericService);

  /** Loads one server-paginated page. The API interceptor maps snake_case fields to camelCase. */
  page(
    query: () => PlatformOrganizationsQuery | undefined,
  ): HttpResourceRef<PlatformOrganizationPage | undefined> {
    return this.http.resource<PlatformOrganizationPage>(() => {
      const value = query();
      if (!value) return undefined;
      return {
        url: `${API.platformOrganizations}?page=${value.page}&size=${value.size}`,
        ...quiet(),
      };
    });
  }

  /** Every organization, read page by page: the API filters nothing, so the screen searches the set. */
  all(enabled: () => boolean): ResourceRef<PlatformOrganizationPage | undefined> {
    return rxResource({
      params: () => (enabled() ? true : undefined),
      stream: () =>
        readAllItems<PlatformOrganization>(page =>
          this.http.get<PlatformOrganizationPage>(
            `${API.platformOrganizations}?page=${page}&size=${READ_SIZE}`,
            quiet(),
          ),
        ),
    });
  }

  /** Loads one organization for its routed detail screen. */
  organization(id: () => string | undefined): HttpResourceRef<PlatformOrganization | undefined> {
    return this.http.resource<PlatformOrganization>(() => {
      const value = id();
      return value ? { url: API.platformOrganization(value), ...quiet() } : undefined;
    });
  }

  /** Creates an organization and asks Users to issue its first administrator invitation. */
  create(body: CreatePlatformOrganizationRequest): Observable<PlatformOrganization> {
    return this.http.post<PlatformOrganization, CreatePlatformOrganizationRequest>(
      API.platformOrganizations,
      body,
      quiet(),
    );
  }

  /** Suspends an organization and revokes its active sessions. */
  suspend(id: string): Observable<void> {
    return this.http.post<void>(API.suspendPlatformOrganization(id), {}, quiet());
  }

  /** Reactivates an organization; its users must sign in again. */
  reactivate(id: string): Observable<void> {
    return this.http.post<void>(API.reactivatePlatformOrganization(id), {}, quiet());
  }

  /** Replaces the full set of email domains allowed for an organization. */
  updateAllowedEmailDomains(
    id: string,
    body: UpdateOrganizationEmailDomainsRequest,
  ): Observable<void> {
    return this.http.put<void, UpdateOrganizationEmailDomainsRequest>(
      API.platformOrganizationEmailDomains(id),
      body,
      quiet(),
    );
  }

  /** Replaces the login name, logo and accent color shown for an organization. */
  updateBranding(id: string, body: UpdatePlatformOrganizationBrandingRequest): Observable<void> {
    return this.http.put<void, UpdatePlatformOrganizationBrandingRequest>(
      API.platformOrganizationBranding(id),
      body,
      quiet(),
    );
  }
}
