import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { skipErrorToast } from '../../../core/http/http-context-tokens';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import {
  AccessScope,
  AccountAccess,
  CopyOrganizationPackRequest,
  CreateOrganizationPackRequest,
  EffectivePermissions,
  PermissionCatalogueItem,
  PermissionEffect,
  PermissionPack,
  PermissionRole,
  RolePermissionPack,
} from './access-admin.models';

/**
 * Options of a request whose failure the screen shows itself, so the global toast is skipped.
 * A new context per request, because the interceptor writes to it.
 */
function quiet(): { context: HttpContext } {
  return { context: skipErrorToast() };
}

/**
 * Read and mutation operations for organization and platform permission administration. Every
 * screen shows the failure of the account reads and of every change next to it (access denied,
 * conflicts, validation), so those skip the global toast; `packs` does it only when the caller
 * asks, because the platform accounts page does not show its failure. `rolePack` takes the same
 * option; its only reader, the account access page, asks for it.
 */
@Injectable({ providedIn: 'root' })
export class AccessAdminService {
  private readonly http = inject(HttpGenericService);

  /** The account access page and the permissions page both show a failed catalogue. */
  catalogue(
    scope: () => AccessScope | undefined,
  ): HttpResourceRef<readonly PermissionCatalogueItem[] | undefined> {
    return this.http.resource(() => {
      const value = scope();
      if (!value) return undefined;
      return {
        url:
          value === 'platform'
            ? API.platformPermissionCatalogue
            : API.organizationPermissionCatalogue,
        ...quiet(),
      };
    });
  }

  /** `quiet` skips the global toast, for a screen that shows the failure itself. */
  packs(
    scope: () => AccessScope | undefined,
    options: { quiet?: boolean } = {},
  ): HttpResourceRef<readonly PermissionPack[] | undefined> {
    return this.http.resource(() => {
      const value = scope();
      if (!value) return undefined;
      const url = value === 'platform' ? API.platformPacks : API.organizationPacks;
      return options.quiet ? { url, ...quiet() } : url;
    });
  }

  /** `quiet` skips the global toast, for a screen that shows the failure itself. */
  rolePack(
    scope: () => AccessScope,
    role: () => PermissionRole | undefined,
    options: { quiet?: boolean } = {},
  ): HttpResourceRef<RolePermissionPack | undefined> {
    return this.http.resource(() => {
      let url: string;
      if (scope() === 'platform') {
        url = API.platformPermissionRole('PLATFORM_SUPER_ADMIN');
      } else {
        const roleValue = role();
        if (!roleValue) return undefined;
        url = API.organizationPermissionRole(roleValue);
      }
      return options.quiet ? { url, ...quiet() } : url;
    });
  }

  /** The account access page shows a failed read with a retry. */
  accountAccess(
    scope: () => AccessScope,
    userId: () => string | undefined,
  ): HttpResourceRef<AccountAccess | undefined> {
    return this.http.resource(() => {
      const id = userId();
      if (!id) return undefined;
      const url =
        scope() === 'platform' ? API.platformAccountAccess(id) : API.organizationAccountAccess(id);
      return { url, ...quiet() };
    });
  }

  /** The account access page shows a failed read with a retry. */
  effectivePermissions(
    scope: () => AccessScope,
    userId: () => string | undefined,
  ): HttpResourceRef<EffectivePermissions | undefined> {
    return this.http.resource(() => {
      const id = userId();
      if (!id) return undefined;
      const url =
        scope() === 'platform'
          ? API.platformAccountEffectivePermissions(id)
          : API.organizationAccountEffectivePermissions(id);
      return { url, ...quiet() };
    });
  }

  createOrganizationPack(body: CreateOrganizationPackRequest): Observable<PermissionPack> {
    return this.createPack('organization', body);
  }

  createPack(scope: AccessScope, body: CreateOrganizationPackRequest): Observable<PermissionPack> {
    const endpoint = scope === 'platform' ? API.platformPacks : API.organizationPacks;
    return this.http.post<PermissionPack, CreateOrganizationPackRequest>(endpoint, body, quiet());
  }

  updatePlatformPack(
    packId: string,
    body: CreateOrganizationPackRequest,
  ): Observable<PermissionPack> {
    return this.http.put<PermissionPack, CreateOrganizationPackRequest>(
      API.platformPack(packId),
      body,
      quiet(),
    );
  }

  copyOrganizationPack(
    packId: string,
    body: CopyOrganizationPackRequest,
  ): Observable<PermissionPack> {
    return this.http.post<PermissionPack, CopyOrganizationPackRequest>(
      API.copyOrganizationPack(packId),
      body,
    );
  }

  updateOrganizationPackPermissions(
    packId: string,
    permissions: readonly string[],
  ): Observable<void> {
    return this.updatePackPermissions('organization', packId, permissions);
  }

  updatePackPermissions(
    scope: AccessScope,
    packId: string,
    permissions: readonly string[],
  ): Observable<void> {
    const endpoint =
      scope === 'platform'
        ? API.platformPackPermissions(packId)
        : API.organizationPackPermissions(packId);
    return this.http.put<void, { permissions: readonly string[] }>(
      endpoint,
      { permissions },
      quiet(),
    );
  }

  /** Drops the organization's customization of a factory pack. */
  resetPackPermissions(packId: string): Observable<void> {
    return this.http.delete<void>(API.organizationPackPermissions(packId), quiet());
  }

  deleteOrganizationPack(packId: string): Observable<void> {
    return this.deletePack('organization', packId);
  }

  deletePack(scope: AccessScope, packId: string): Observable<void> {
    const endpoint = scope === 'platform' ? API.platformPack(packId) : API.organizationPack(packId);
    return this.http.delete<void>(endpoint, quiet());
  }

  setPackDefault(
    scope: AccessScope,
    packId: string,
    role: PermissionRole | null,
  ): Observable<void> {
    const endpoint =
      scope === 'platform' ? API.platformPackDefault(packId) : API.organizationPackDefault(packId);
    return this.http.put<void, { default_for_role: PermissionRole | null }>(
      endpoint,
      { default_for_role: role },
      quiet(),
    );
  }

  assignPack(scope: AccessScope, userId: string, packId: string): Observable<void> {
    const endpoint =
      scope === 'platform'
        ? API.platformAccountPack(userId, packId)
        : API.organizationAccountPack(userId, packId);
    return this.http.put<void>(endpoint, null, quiet());
  }

  removePack(scope: AccessScope, userId: string, packId: string): Observable<void> {
    const endpoint =
      scope === 'platform'
        ? API.platformAccountPack(userId, packId)
        : API.organizationAccountPack(userId, packId);
    return this.http.delete<void>(endpoint, quiet());
  }

  setPermission(
    scope: AccessScope,
    userId: string,
    permissionCode: string,
    effect: PermissionEffect,
  ): Observable<void> {
    const endpoint =
      scope === 'platform'
        ? API.platformAccountPermission(userId, permissionCode)
        : API.organizationAccountPermission(userId, permissionCode);
    return this.http.put<void, { effect: PermissionEffect }>(endpoint, { effect }, quiet());
  }

  clearPermission(scope: AccessScope, userId: string, permissionCode: string): Observable<void> {
    const endpoint =
      scope === 'platform'
        ? API.platformAccountPermission(userId, permissionCode)
        : API.organizationAccountPermission(userId, permissionCode);
    return this.http.delete<void>(endpoint, quiet());
  }
}
