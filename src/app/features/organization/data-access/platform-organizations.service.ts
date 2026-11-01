import { HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Observable, from, map, switchMap, throwError } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService, skipErrorToast } from '../../../core/http';
import { putFileToPresignedUrl } from '../../../core/http/presigned-upload';
import {
  CreatePlatformOrganizationRequest,
  OrganizationLogoUploadUrl,
  PlatformOrganization,
  PlatformOrganizationPage,
  PlatformOrganizationsQuery,
  UpdatePlatformOrganizationBrandingRequest,
} from './platform-organizations.models';
import { UpdateOrganizationEmailDomainsRequest } from './organization-domains.models';
import { LOGO_MAX_BYTES, LogoTooLargeError, downscaleLogo } from './organization-logo.models';
import { readAllItems } from './read-all-items';

/** Rows asked per request when the whole directory is read. */
const READ_SIZE = 100;

/** Users API for platform organization management. */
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
      return `${API.platformOrganizations}?page=${value.page}&size=${value.size}`;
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
          ),
        ),
    });
  }

  /** Loads one organization for its routed detail screen. */
  organization(id: () => string | undefined): HttpResourceRef<PlatformOrganization | undefined> {
    return this.http.resource<PlatformOrganization>(() => {
      const value = id();
      return value ? API.platformOrganization(value) : undefined;
    });
  }

  /** Creates an organization and asks Users to issue its first administrator invitation. */
  create(body: CreatePlatformOrganizationRequest): Observable<PlatformOrganization> {
    return this.http.post<PlatformOrganization, CreatePlatformOrganizationRequest>(
      API.platformOrganizations,
      body,
    );
  }

  /** Suspends an organization and revokes its active sessions. */
  suspend(id: string): Observable<void> {
    return this.http.post<void>(API.suspendPlatformOrganization(id), {});
  }

  /** Reactivates an organization; its users must sign in again. */
  reactivate(id: string): Observable<void> {
    return this.http.post<void>(API.reactivatePlatformOrganization(id), {});
  }

  /** Replaces the full set of email domains allowed for an organization. */
  updateAllowedEmailDomains(
    id: string,
    body: UpdateOrganizationEmailDomainsRequest,
  ): Observable<void> {
    return this.http.put<void, UpdateOrganizationEmailDomainsRequest>(
      API.platformOrganizationEmailDomains(id),
      body,
    );
  }

  /** Replaces the login name, logo and accent color shown for an organization. */
  updateBranding(id: string, body: UpdatePlatformOrganizationBrandingRequest): Observable<void> {
    return this.http.put<void, UpdatePlatformOrganizationBrandingRequest>(
      API.platformOrganizationBranding(id),
      body,
    );
  }

  /** Step 1 of a logo upload: asks users-service for a presigned PUT url. The form shows the error. */
  requestLogoUpload(file: File): Observable<OrganizationLogoUploadUrl> {
    return this.http.post<OrganizationLogoUploadUrl>(
      API.platformOrganizationLogoUploadUrl,
      { contentType: file.type, size: file.size },
      { context: skipErrorToast() },
    );
  }

  /** Step 3: tells users-service the object is uploaded; it replaces the previous logo. */
  confirmLogo(id: string, key: string): Observable<PlatformOrganization> {
    return this.http.put<PlatformOrganization>(
      API.platformOrganizationLogo(id),
      { key },
      { context: skipErrorToast() },
    );
  }

  /** Removes the stored logo; the organization falls back to its initials. */
  deleteLogo(id: string): Observable<void> {
    return this.http.delete<void>(API.platformOrganizationLogo(id), { context: skipErrorToast() });
  }

  /** Existing organization: presign, PUT the bytes, confirm; emits the updated organization. */
  uploadLogo(id: string, file: File): Observable<PlatformOrganization> {
    return this.uploadLogoForCreate(file).pipe(switchMap(key => this.confirmLogo(id, key)));
  }

  /** New organization: shrink (then enforce the size cap on the result), presign and PUT the bytes; emits the key the create request carries. */
  uploadLogoForCreate(file: File): Observable<string> {
    return from(downscaleLogo(file)).pipe(
      switchMap(small =>
        small.size > LOGO_MAX_BYTES
          ? throwError(() => new LogoTooLargeError())
          : this.requestLogoUpload(small).pipe(
              switchMap(({ url, key }) => putFileToPresignedUrl(url, small).pipe(map(() => key))),
            ),
      ),
    );
  }
}
