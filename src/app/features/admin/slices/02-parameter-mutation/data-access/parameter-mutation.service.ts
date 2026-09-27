import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';
import { generateIdempotencyKey } from './idempotency-key';
import { ParameterToEdit, UpdateParameterPayload } from './parameter-mutation.models';

/**
 * Sends a parameter change to the backend (HU01 CA1/CA2/CA4).
 *
 * `PUT /api/administration/parameters/{key}` — path verified against the
 * real `ParameterController` (backend, feature/us-01-parametros); do not
 * confuse it with `/api/v1/parameters` from an earlier draft of the plan.
 */
@Injectable({ providedIn: 'root' })
export class ParameterMutationService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Modifies a parameter, going forward and creating a new version.
   *
   * The request skips the case converter: the Backoffice is camelCase end to
   * end, and the value is free JSON whose own keys (e.g. `levelCurve` inside
   * PAR-09) must be stored exactly as the admin typed them.
   *
   * @param key parameter identifier, e.g. "PAR-01"
   * @param payload new value and reason for the change
   * @param idempotencyKey deduplication key for the request (CA2). Defaults
   *   to a fresh UUIDv4 per call; a caller retrying the exact same attempt
   *   (e.g. after a network timeout) should pass the same key back in so the
   *   backend recognizes it as a replay instead of a new change.
   * @returns the resulting value and version
   */
  update(
    key: string,
    payload: UpdateParameterPayload,
    idempotencyKey: string = generateIdempotencyKey(),
  ): Observable<ParameterToEdit> {
    return this.httpService.put<ParameterToEdit, UpdateParameterPayload>(
      `/administration/parameters/${encodeURIComponent(key)}`,
      payload,
      {
        headers: { 'Idempotency-Key': idempotencyKey },
        context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
      },
    );
  }
}
