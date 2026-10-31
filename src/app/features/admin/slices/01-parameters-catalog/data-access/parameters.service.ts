import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { skipCaseConversion } from '../../../../../core/interceptors/case-converter.interceptor';

import {
  GlobalParameter,
  ParameterOrigin,
  ParameterReadiness,
  isDynamicParameterKey,
} from './global-parameter.model';
import {
  ParameterDefinitionRequest,
  ParameterDefinitionResponse,
  MicroserviceCapabilitiesResponse,
} from './parameter-definition-creation.models';

/** Endpoint of the parameters registry owned by the Backoffice (HU01). */
export const PARAMETERS_ENDPOINT = '/backoffice/parameters';

/**
 * A parameter as Backoffice `ParameterResponseDto` sends it, read without the case converter.
 * Every field is camelCase except `value_type` and `updated_at`: a new snake_case field of the
 * DTO must be added here and mapped in `toGlobalParameter`, or it is dropped.
 */
type WireParameter = Omit<GlobalParameter, 'valueType' | 'updatedAt' | 'ownerMicroservice'> & {
  value_type?: string;
  updated_at?: string;
  owner_microservice?: string;
  dynamic?: boolean;
  origin?: ParameterOrigin;
  readiness?: ParameterReadiness;
  drift?: boolean;
};

function toGlobalParameter({
  value_type,
  updated_at,
  owner_microservice,
  dynamic,
  ...param
}: WireParameter): GlobalParameter {
  const computedDynamic = dynamic ?? (isDynamicParameterKey(param.key) ? true : undefined);
  return {
    ...param,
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

  /**
   * Reactive query for every parameter stored in the Backoffice registry.
   *
   * Skips the case converter like the update does: the value is free JSON whose keys
   * (e.g. PAR-12 `initial_lives`) must reach the edit form, and go back, exactly as stored.
   * A body that is not an array (empty, `null`, an envelope) reads as no parameters, so the
   * catalog still shows the static ones. The catalog tells a failure itself, so no global toast
   * repeats it.
   */
  parametersResource(): HttpResourceRef<GlobalParameter[] | undefined> {
    return this.httpService.resource<GlobalParameter[]>(
      () => ({
        url: PARAMETERS_ENDPOINT,
        context: skipCaseConversion().set(SKIP_ERROR_TOAST, true),
      }),
      { parse: raw => (Array.isArray(raw) ? (raw as WireParameter[]).map(toGlobalParameter) : []) },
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
        url: `${PARAMETERS_ENDPOINT}/capabilities?owner=${encodeURIComponent(owner)}`,
        context: skipCaseConversion().set(SKIP_ERROR_TOAST, true),
      };
    });
  }

  /**
   * Registers a new dynamic parameter definition in the Backoffice registry (HU18, S3-03/S3-07).
   * The create drawer (in the catalog and in the system settings) explains a failure itself, so
   * neither the global toast nor the Backoffice banner repeats it.
   *
   * @param payload Request payload declaring key, name, microservice, type, data type and rules.
   * @returns Observable emitting the created definition response.
   */
  createParameter(payload: ParameterDefinitionRequest): Observable<ParameterDefinitionResponse> {
    return this.httpService.post<ParameterDefinitionRequest, ParameterDefinitionResponse>(
      PARAMETERS_ENDPOINT,
      payload,
      { context: skipCaseConversion().set(SKIP_ERROR_TOAST, true) },
    );
  }
}
