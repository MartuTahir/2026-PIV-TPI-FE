import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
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

/** Read and mutation operations for organization and platform permission administration. */
@Injectable({ providedIn: 'root' })
export class AccessAdminService {
  private readonly http = inject(HttpGenericService);

  catalogue(
    scope: () => AccessScope | undefined,
  ): HttpResourceRef<readonly PermissionCatalogueItem[] | undefined> {
    return this.http.resource(() => {
      const value = scope();
      if (!value) return undefined;
      return value === 'platform'
        ? API.platformPermissionCatalogue
        : API.organizationPermissionCatalogue;
    });
  }

  packs(
    scope: () => AccessScope | undefined,
  ): HttpResourceRef<readonly PermissionPack[] | undefined> {
    return this.http.resource(() => {
      const value = scope();
      if (!value) return undefined;
      return value === 'platform' ? API.platformPacks : API.organizationPacks;
    });
  }

  rolePack(
    scope: () => AccessScope,
    role: () => PermissionRole | undefined,
  ): HttpResourceRef<RolePermissionPack | undefined> {
    return this.http.resource(() => {
      const scopeValue = scope();
      if (scopeValue === 'platform') {
        return API.platformPermissionRole('PLATFORM_SUPER_ADMIN');
      }
      const roleValue = role();
      if (!roleValue) return undefined;
      return API.organizationPermissionRole(roleValue);
    });
  }

  accountAccess(
    scope: () => AccessScope,
    userId: () => string | undefined,
  ): HttpResourceRef<AccountAccess | undefined> {
    return this.http.resource(() => {
      const id = userId();
      if (!id) return undefined;
      return scope() === 'platform'
        ? API.platformAccountAccess(id)
        : API.organizationAccountAccess(id);
    });
  }

  effectivePermissions(
    scope: () => AccessScope,
    userId: () => string | undefined,
  ): HttpResourceRef<EffectivePermissions | undefined> {
    return this.http.resource(() => {
      const id = userId();
      if (!id) return undefined;
      return scope() === 'platform'
        ? API.platformAccountEffectivePermissions(id)
        : API.organizationAccountEffectivePermissions(id);
    });
  }

  createOrganizationPack(body: CreateOrganizationPackRequest): Observable<PermissionPack> {
    return this.createPack('organization', body);
  }

  createPack(scope: AccessScope, body: CreateOrganizationPackRequest): Observable<PermissionPack> {
    const endpoint = scope === 'platform' ? API.platformPacks : API.organizationPacks;
    return this.http.post<PermissionPack, CreateOrganizationPackRequest>(endpoint, body);
  }

  updatePlatformPack(
    packId: string,
    body: CreateOrganizationPackRequest,
  ): Observable<PermissionPack> {
    return this.http.put<PermissionPack, CreateOrganizationPackRequest>(
      API.platformPack(packId),
      body,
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
    return this.http.put<void, { permissions: readonly string[] }>(endpoint, { permissions });
  }

  /** Drops the organization's customization of a factory pack. */
  resetPackPermissions(packId: string): Observable<void> {
    return this.http.delete<void>(API.organizationPackPermissions(packId));
  }

  deleteOrganizationPack(packId: string): Observable<void> {
    return this.deletePack('organization', packId);
  }

  deletePack(scope: AccessScope, packId: string): Observable<void> {
    const endpoint = scope === 'platform' ? API.platformPack(packId) : API.organizationPack(packId);
    return this.http.delete<void>(endpoint);
  }

  setPackDefault(
    scope: AccessScope,
    packId: string,
    role: PermissionRole | null,
  ): Observable<void> {
    const endpoint =
      scope === 'platform' ? API.platformPackDefault(packId) : API.organizationPackDefault(packId);
    return this.http.put<void, { default_for_role: PermissionRole | null }>(endpoint, {
      default_for_role: role,
    });
  }

  assignPack(scope: AccessScope, userId: string, packId: string): Observable<void> {
    const endpoint =
      scope === 'platform'
        ? API.platformAccountPack(userId, packId)
        : API.organizationAccountPack(userId, packId);
    return this.http.put<void>(endpoint, null);
  }

  removePack(scope: AccessScope, userId: string, packId: string): Observable<void> {
    const endpoint =
      scope === 'platform'
        ? API.platformAccountPack(userId, packId)
        : API.organizationAccountPack(userId, packId);
    return this.http.delete<void>(endpoint);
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
    return this.http.put<void, { effect: PermissionEffect }>(endpoint, { effect });
  }

  clearPermission(scope: AccessScope, userId: string, permissionCode: string): Observable<void> {
    const endpoint =
      scope === 'platform'
        ? API.platformAccountPermission(userId, permissionCode)
        : API.organizationAccountPermission(userId, permissionCode);
    return this.http.delete<void>(endpoint);
  }
}
