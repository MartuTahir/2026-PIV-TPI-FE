import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import {
  BasePackHistoryEntry,
  PermissionCatalogueItem,
  PermissionPack,
} from './access-admin.models';

/** How many history entries the base packs screen shows. */
export const BASE_PACK_HISTORY_LIMIT = 20;

/** Reads and edits the platform-wide base packs every organization starts from. */
@Injectable({ providedIn: 'root' })
export class BasePacksService {
  private readonly http = inject(HttpGenericService);

  packs(): HttpResourceRef<readonly PermissionPack[] | undefined> {
    return this.http.resource(() => API.platformBasePacks);
  }

  /** The whole catalogue, of both scopes, with the registry's labels. */
  catalogue(): HttpResourceRef<readonly PermissionCatalogueItem[] | undefined> {
    return this.http.resource(() => API.platformBasePackCatalogue);
  }

  history(): HttpResourceRef<readonly BasePackHistoryEntry[] | undefined> {
    return this.http.resource(
      () => `${API.platformBasePackHistory}?limit=${BASE_PACK_HISTORY_LIMIT}`,
    );
  }

  /** Adds a permission; ADMIN and ORG_ADMIN change together. */
  addPermission(packKey: string, code: string): Observable<void> {
    return this.http.put<void>(API.platformBasePackPermission(packKey, code), null);
  }

  /** Removes a permission; ADMIN and ORG_ADMIN change together. */
  removePermission(packKey: string, code: string): Observable<void> {
    return this.http.delete<void>(API.platformBasePackPermission(packKey, code));
  }
}
