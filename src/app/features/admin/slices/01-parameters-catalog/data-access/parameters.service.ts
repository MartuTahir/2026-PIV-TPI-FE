import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';

import { GlobalParameter } from './global-parameter.model';

/** Endpoint of the parameters registry owned by the Backoffice (HU01). */
export const PARAMETERS_ENDPOINT = '/backoffice/parameters';

type WireParameter = GlobalParameter & { value_type?: string; updated_at?: string };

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
   */
  parametersResource(): HttpResourceRef<GlobalParameter[] | undefined> {
    return this.httpService.resource<GlobalParameter[]>(
      () => ({
        url: PARAMETERS_ENDPOINT,
        context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
      }),
      {
        parse: raw =>
          (raw as WireParameter[]).map(({ value_type, updated_at, ...param }) => ({
            ...param,
            valueType: param.valueType ?? value_type,
            updatedAt: param.updatedAt ?? updated_at,
          })),
      },
    );
  }
}
