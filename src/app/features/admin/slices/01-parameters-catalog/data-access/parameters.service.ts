import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService, skipErrorToast, SKIP_ERROR_TOAST } from '../../../../../core/http';
import { skipCaseConversion } from '../../../../../core/interceptors/case-converter.interceptor';
import { OrganizationScopedStorageService } from '../../../../../core/organization/organization-scoped-storage.service';

import {
  GlobalParameter,
  ParameterOrigin,
  ParameterReadiness,
  ParameterClassification,
  isDynamicParameterKey,
} from './global-parameter.model';
import {
  ParameterDefinitionRequest,
  ParameterDefinitionResponse,
  MicroserviceCapabilitiesResponse,
} from './parameter-definition-creation.models';
import { ParameterFileFormat } from './parameter-export';

/** Endpoint of the parameters registry owned by the Backoffice (HU01). */
export const PARAMETERS_ENDPOINT = '/backoffice/parameters';

/** Endpoint that builds one tab of the registry as a PDF or Excel file. */
export const PARAMETERS_EXPORT_ENDPOINT = `${PARAMETERS_ENDPOINT}/export`;

/**
 * A parameter as Backoffice `ParameterResponseDto` sends it, read without the case converter.
 * Every field is camelCase except `value_type` and `updated_at`: a new snake_case field of the
 * DTO must be added here and mapped in `toGlobalParameter`, or it is dropped.
 */
type WireParameter = Omit<
  GlobalParameter,
  'valueType' | 'updatedAt' | 'ownerMicroservice' | 'parameterType'
> & {
  value_type?: string;
  updated_at?: string;
  owner_microservice?: string;
  parameter_type?: ParameterClassification;
  parameterType?: ParameterClassification;
  dynamic?: boolean;
  origin?: ParameterOrigin;
  readiness?: ParameterReadiness;
  drift?: boolean;
};

/**
 * PageDto envelope returned by Backoffice when query contains page or size.
 */
interface WirePageEnvelope<T> {
  content?: T[];
  page?: number;
  size?: number;
  total_elements?: number;
  total_pages?: number;
}

export function toGlobalParameter({
  value_type,
  updated_at,
  owner_microservice,
  parameter_type,
  parameterType,
  dynamic,
  ...param
}: WireParameter): GlobalParameter {
  const computedDynamic = dynamic ?? (isDynamicParameterKey(param.key) ? true : undefined);
  const resolvedType = parameter_type ?? parameterType;
  return {
    ...param,
    ...(resolvedType !== undefined ? { parameterType: resolvedType } : {}),
    ...(computedDynamic !== undefined ? { dynamic: computedDynamic } : {}),
    ...(value_type === undefined ? {} : { valueType: value_type }),
    ...(updated_at === undefined ? {} : { updatedAt: updated_at }),
    ...(owner_microservice === undefined ? {} : { ownerMicroservice: owner_microservice }),
  };
}

/**
 * Data-access service for the global parameters catalog (Slice 01, HU01).
 *
 * The endpoint returns a plain JSON array (no `ApiResponse` envelope).
 * Resources must be created from an injection context (e.g. a component
 * field initializer).
 */
@Injectable({ providedIn: 'root' })
export class ParametersService {
  private readonly httpService = inject(HttpGenericService);
  private readonly scope = inject(OrganizationScopedStorageService).scope;

  /**
   * Reactive query for every parameter stored in the Backoffice registry.
   *
   * Skips the case converter like the update does: the value is free JSON whose keys
   * (e.g. PAR-12 `initial_lives`) must reach the edit form, and go back, exactly as stored.
   * A body that is not an array (empty, `null`, an envelope) reads as no parameters, so the
   * catalog still shows the static ones. The catalog tells a failure itself, so no global toast
   * repeats it.
   */
  /**
   * Reactive query for parameters stored in the Backoffice registry.
   *
   * Slices by page and size when pagination parameters are provided, receiving
   * the PageDto envelope from GET /backoffice/parameters?page=X&size=Y.
   * Accepts both flat arrays and paginated PageDto envelopes for robust backwards compatibility.
   */
  parametersResource(
    pagination?: () => { page: number; size: number } | undefined,
  ): HttpResourceRef<GlobalParameter[] | undefined> {
    return this.httpService.resource<GlobalParameter[]>(
      () => ({
        // The registry is the organization's own: a new scope fetches it again instead of keeping
        // the previous organization's list.
        url: ((): string => {
          const p = pagination?.();
          const base = this.inScope(PARAMETERS_ENDPOINT);
          return p !== undefined ? `${base}?page=${p.page}&size=${p.size}` : base;
        })(),
        context: skipCaseConversion().set(SKIP_ERROR_TOAST, true),
      }),
      {
        parse: (raw: unknown): GlobalParameter[] => {
          if (Array.isArray(raw)) {
            return (raw as WireParameter[]).map(toGlobalParameter);
          }
          if (
            raw &&
            typeof raw === 'object' &&
            Array.isArray((raw as WirePageEnvelope<WireParameter>).content)
          ) {
            return ((raw as WirePageEnvelope<WireParameter>).content ?? []).map(toGlobalParameter);
          }
          return [];
        },
      },
    );
  }

  /**
   * Queries capabilities declared by a microservice via Backoffice (Phase 2, Issue #1055).
   *
   * @param ownerMicroservice function returning the selected microservice key.
   */
  capabilitiesResource(
    ownerMicroservice: () => string | undefined,
  ): HttpResourceRef<MicroserviceCapabilitiesResponse | undefined> {
    return this.httpService.resource<MicroserviceCapabilitiesResponse>(() => {
      const owner = ownerMicroservice();
      if (!owner) {
        return undefined;
      }
      return {
        url: this.inScope(`${PARAMETERS_ENDPOINT}/capabilities?owner=${encodeURIComponent(owner)}`),
        context: skipCaseConversion().set(SKIP_ERROR_TOAST, true),
      };
    });
  }

  /**
   * Registers a new dynamic parameter definition in the Backoffice registry (HU18, S3-03/S3-07).
   *
   * @param payload Request payload declaring key, name, microservice, type, data type and rules.
   * @returns Observable emitting the created definition response.
   */
  createParameter(payload: ParameterDefinitionRequest): Observable<ParameterDefinitionResponse> {
    return this.httpService.post<ParameterDefinitionResponse, ParameterDefinitionRequest>(
      PARAMETERS_ENDPOINT,
      payload,
      // Both forms that create a parameter show the failure under it (createError).
      { context: skipErrorToast(skipCaseConversion()) },
    );
  }

  /**
   * Downloads one tab of the registry as a file the Backoffice builds. The file holds every
   * parameter of the tab for the active organization, whatever the screen filters. The page
   * words any failure in its own toast, so the global one is skipped.
   *
   * @param type tab of the catalog: SYSTEM or COURSE parameters.
   * @param format file format the Backoffice builds.
   * @returns an Observable emitting the file as a Blob.
   */
  downloadParametersExport(
    type: ParameterClassification,
    format: ParameterFileFormat,
  ): Observable<Blob> {
    return this.httpService.getBlob(PARAMETERS_EXPORT_ENDPOINT, {
      params: { type, format },
      context: skipErrorToast(),
    });
  }

  /**
   * Reads the active scope so a resource that calls this inside its request refetches when the
   * organization or account changes. The URL is returned untouched: the organization travels in
   * the session, never in the query.
   */
  private inScope(url: string): string {
    this.scope();
    return url;
  }
}
