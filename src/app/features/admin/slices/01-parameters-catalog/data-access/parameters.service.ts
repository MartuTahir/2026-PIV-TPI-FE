import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../../core/http';

import { GlobalParameter } from './global-parameter.model';

/** Endpoint of the parameters registry owned by the Backoffice (HU01). */
export const PARAMETERS_ENDPOINT = '/administration/parameters';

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

  /** Reactive query for every parameter stored in the Backoffice registry. */
  parametersResource(): HttpResourceRef<GlobalParameter[] | undefined> {
    return this.httpService.resource<GlobalParameter[]>(() => PARAMETERS_ENDPOINT);
  }
}
