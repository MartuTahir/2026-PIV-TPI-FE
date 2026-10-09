import { HttpContext } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, tap, throwError } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';
import { snakeToCamel, transformKeys } from '../../../../../core/utils/case-converter.util';
import {
  CreateProviderCredentialRequest,
  DiscoveredModel,
  ProviderCredentialSummary,
  ProviderSummary,
  RawCredentialDto,
  RawDiscoveredModelDto,
  RawProviderDto,
  RawTestModelResponseDto,
  TestModelRequest,
  TestModelResponse,
  toDiscoveredModel,
  toProviderCredentialSummary,
  toProviderSummary,
  toTestModelResponse,
} from './llm-provider.models';

/**
 * Endpoints for Backoffice LLM administration.
 */
export const LLM_PROVIDERS_ENDPOINT = '/backoffice/llm/providers';
export const LLM_CREDENTIALS_ENDPOINT = '/backoffice/llm/provider-credentials';

/**
 * HTTP options that skip the global case converter. Only the credential creation uses them:
 * its `configuration` and `secrets` maps have data as keys (`apiKey`), which the converter
 * would rename (`api_key`). That request is built in snake_case by hand instead.
 */
export const KEEP_MAP_KEYS_OPTIONS = {
  context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
};

/**
 * Data access service for LLM Providers and Credentials.
 * Connects to `/api/backoffice/llm/...` via HttpGenericService.
 * Enforces key masking and strictly prevents plaintext secret retention.
 */
@Injectable({ providedIn: 'root' })
export class LlmProvidersService {
  private readonly http = inject(HttpGenericService);

  /**
   * Installed providers supported by the platform.
   */
  readonly providers = signal<ProviderSummary[]>([]);

  /**
   * List of configured credentials with masked secrets.
   */
  readonly credentials = signal<ProviderCredentialSummary[]>([]);

  /**
   * Currently selected credential for model discovery / connectivity test.
   */
  readonly selectedCredentialId = signal<string | null>(null);

  /**
   * Models already discovered, by credential id. The credentials table shows them as chips.
   */
  readonly modelsByCredential = signal<Record<string, DiscoveredModel[]>>({});

  /**
   * Models discovered for the currently selected credential.
   */
  readonly discoveredModels = signal<DiscoveredModel[]>([]);

  /**
   * Loading state for providers fetch.
   */
  readonly isLoadingProviders = signal<boolean>(false);

  /**
   * Loading state for credentials fetch.
   */
  readonly isLoadingCredentials = signal<boolean>(false);

  /**
   * Combined loading indicator for initial queries.
   */
  readonly isLoading = computed(() => this.isLoadingProviders() || this.isLoadingCredentials());

  /**
   * General error message from last operation, if any.
   */
  readonly error = signal<string | null>(null);

  /**
   * Loads installed providers from the backend.
   *
   * @returns Observable of provider summaries
   */
  loadProviders(): Observable<ProviderSummary[]> {
    this.isLoadingProviders.set(true);
    this.error.set(null);
    return this.http.get<RawProviderDto[]>(LLM_PROVIDERS_ENDPOINT).pipe(
      map(items => (items ?? []).map(toProviderSummary)),
      tap(providers => {
        this.providers.set(providers);
        this.isLoadingProviders.set(false);
      }),
      catchError((err: unknown) => {
        this.isLoadingProviders.set(false);
        this.error.set(err instanceof Error ? err.message : 'Error al cargar proveedores.');
        return throwError((): unknown => err);
      }),
    );
  }

  /**
   * Loads registered credentials from the backend.
   *
   * @returns Observable of credential summaries
   */
  loadCredentials(): Observable<ProviderCredentialSummary[]> {
    this.isLoadingCredentials.set(true);
    this.error.set(null);
    return this.http.get<RawCredentialDto[]>(LLM_CREDENTIALS_ENDPOINT).pipe(
      map(items => (items ?? []).map(toProviderCredentialSummary)),
      tap(credentials => {
        this.credentials.set(credentials);
        this.isLoadingCredentials.set(false);
      }),
      catchError((err: unknown) => {
        this.isLoadingCredentials.set(false);
        this.error.set(err instanceof Error ? err.message : 'Error al cargar credenciales.');
        return throwError((): unknown => err);
      }),
    );
  }

  /**
   * Registers a new provider credential on the backend.
   * Immediately masks the secret key and never retains the plaintext secret.
   *
   * @param request credential payload with plaintext key
   * @returns Observable of created credential summary
   */
  createCredential(
    request: CreateProviderCredentialRequest,
  ): Observable<ProviderCredentialSummary> {
    if (!request.providerKey?.trim()) {
      return throwError(() => new Error('El proveedor es obligatorio.'));
    }
    if (!request.displayName?.trim()) {
      return throwError(() => new Error('El nombre identificatorio es obligatorio.'));
    }
    if (!request.apiKey?.trim()) {
      return throwError(() => new Error('La API key es obligatoria.'));
    }

    // Built in the snake_case of the wire: the case converter is skipped so the keys of
    // `configuration` and `secrets` travel exactly as given.
    const payload = {
      provider_key: request.providerKey.trim(),
      display_name: request.displayName.trim(),
      configuration: request.configuration ?? {},
      secrets: request.secrets ?? { apiKey: request.apiKey.trim() },
    };

    return this.http
      .post<unknown, typeof payload>(LLM_CREDENTIALS_ENDPOINT, payload, KEEP_MAP_KEYS_OPTIONS)
      .pipe(
        // The converter was skipped, so the snake_case answer is read here.
        map(dto =>
          toProviderCredentialSummary(transformKeys(dto, snakeToCamel) as RawCredentialDto),
        ),
        tap(created => {
          this.credentials.update(current => [...current, created]);
        }),
      );
  }

  /**
   * Disables an active credential.
   *
   * @param credentialId unique identifier of the credential
   */
  disableCredential(credentialId: string): Observable<void> {
    return this.http
      .delete<void>(`${LLM_CREDENTIALS_ENDPOINT}/${encodeURIComponent(credentialId)}`)
      .pipe(
        tap(() => {
          this.credentials.update(list =>
            list.map(c =>
              c.id === credentialId
                ? { ...c, active: false, status: 'DISABLED', updatedAt: new Date().toISOString() }
                : c,
            ),
          );
          if (this.selectedCredentialId() === credentialId) {
            this.selectedCredentialId.set(null);
            this.discoveredModels.set([]);
          }
        }),
      );
  }

  /**
   * Discovers available models for a given credential.
   *
   * @param credentialId unique identifier of the credential
   * @returns Observable of discovered models
   */
  discoverModels(credentialId: string): Observable<DiscoveredModel[]> {
    const cred = this.credentials().find(c => c.id === credentialId);
    if (!cred) {
      return throwError(() => new Error(`No se encontró la credencial con ID "${credentialId}".`));
    }

    return this.http
      .post<RawDiscoveredModelDto[]>(
        `${LLM_CREDENTIALS_ENDPOINT}/${encodeURIComponent(credentialId)}/discover-models`,
        {},
      )
      .pipe(
        map(items => (items ?? []).map(toDiscoveredModel)),
        tap(models => {
          this.selectedCredentialId.set(credentialId);
          this.discoveredModels.set(models);
          this.modelsByCredential.update(current => ({ ...current, [credentialId]: models }));
        }),
      );
  }

  /**
   * Performs connectivity test for a specific model under a credential.
   *
   * @param credentialId unique identifier of the credential
   * @param modelId model identifier
   * @returns Observable of test response with status and latency
   */
  testModel(credentialId: string, modelId: string): Observable<TestModelResponse> {
    const cred = this.credentials().find(c => c.id === credentialId);
    if (!cred) {
      return throwError(() => new Error(`No se encontró la credencial con ID "${credentialId}".`));
    }
    if (!cred.active) {
      return throwError(
        () => new Error('No se puede probar la conectividad de una credencial deshabilitada.'),
      );
    }

    const payload: TestModelRequest = { modelId };

    return this.http
      .post<RawTestModelResponseDto, TestModelRequest>(
        `${LLM_CREDENTIALS_ENDPOINT}/${encodeURIComponent(credentialId)}/test-model`,
        payload,
      )
      .pipe(map(toTestModelResponse));
  }
}
