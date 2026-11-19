import { inject, Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../../../core/http';
import {
  StudentKeysAdminModel,
  StudentKeysAdminModelsResponse,
  StudentKeysCatalogRequest,
  StudentKeysModelMark,
  StudentKeysModelsRequest,
  StudentKeysProviderEntry,
  StudentKeysProviderRequest,
  StudentKeysProvidersResponse,
  StudentKeysSettings,
  StudentKeysSettingsRequest,
} from './student-keys-admin.models';

const SETTINGS_URL = '/llm/admin/student-keys/settings';
const PROVIDERS_URL = '/llm/admin/student-keys/providers';
const MODELS_URL = '/llm/admin/byok-models';
const CATALOG_URL = '/llm/admin/byok-models/catalog';

/**
 * llm-service API of the students' own keys for the whole organization. The screen tells every
 * failure itself, so the requests skip the global toast.
 */
@Injectable({ providedIn: 'root' })
export class StudentKeysAdminService {
  private readonly http = inject(HttpGenericService);

  settings(): Observable<StudentKeysSettings> {
    return this.http.get<StudentKeysSettings>(SETTINGS_URL, { context: skipErrorToast() });
  }

  saveSettings(enabled: boolean): Observable<StudentKeysSettings> {
    return this.http.put<StudentKeysSettings, StudentKeysSettingsRequest>(
      SETTINGS_URL,
      { enabled },
      { context: skipErrorToast() },
    );
  }

  providers(): Observable<readonly StudentKeysProviderEntry[]> {
    return this.http
      .get<StudentKeysProvidersResponse>(PROVIDERS_URL, { context: skipErrorToast() })
      .pipe(map(response => response.providers));
  }

  saveProvider(provider: string, enabled: boolean): Observable<StudentKeysProviderEntry> {
    return this.http.put<StudentKeysProviderEntry, StudentKeysProviderRequest>(
      `${PROVIDERS_URL}/${encodeURIComponent(provider)}`,
      { enabled },
      { context: skipErrorToast() },
    );
  }

  models(): Observable<readonly StudentKeysAdminModel[]> {
    return this.http
      .get<StudentKeysAdminModelsResponse>(MODELS_URL, { context: skipErrorToast() })
      .pipe(map(response => response.models));
  }

  saveModels(
    models: readonly StudentKeysModelMark[],
  ): Observable<readonly StudentKeysAdminModel[]> {
    return this.http
      .put<StudentKeysAdminModelsResponse, StudentKeysModelsRequest>(
        MODELS_URL,
        { models },
        { context: skipErrorToast() },
      )
      .pipe(map(response => response.models));
  }

  addCatalogModel(modelId: string): Observable<StudentKeysAdminModel> {
    const body: StudentKeysCatalogRequest = { provider: 'chatgpt-codex', modelId };
    return this.http.post<StudentKeysAdminModel, StudentKeysCatalogRequest>(CATALOG_URL, body, {
      context: skipErrorToast(),
    });
  }

  removeCatalogModel(deploymentId: string): Observable<void> {
    return this.http.delete<void>(`${CATALOG_URL}/${encodeURIComponent(deploymentId)}`, {
      context: skipErrorToast(),
    });
  }
}
