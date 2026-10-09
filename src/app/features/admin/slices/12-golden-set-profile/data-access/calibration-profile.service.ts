import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../../core/http';
import { GOLDEN_SET_API_BASE, keepWireCase } from '../../../data-access/calibration-facade';

/** Endpoint of the institutional calibration profile facade owned by the Backoffice (#3537). */
export const CALIBRATION_PROFILE_ENDPOINT = `${GOLDEN_SET_API_BASE}/profile`;

/**
 * Data-access service of the golden set profile slice (S12, HU06).
 *
 * T07 owns the institutional calibration profile: the Backoffice facade forwards what
 * T07 answers (a free object, the schema is not closed yet) and answers 204 when T07
 * has no profile. The query skips the case converter, so the answer arrives exactly
 * as T07 sent it and the page reads it through the tolerant helpers of
 * `calibration-profile.models`.
 */
@Injectable({ providedIn: 'root' })
export class CalibrationProfileService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query of the institutional calibration profile. The answer is a free
   * object, so it is returned untouched and normalized by the caller.
   *
   * @returns the raw answer: undefined while it loads and null when T07 has no profile (204).
   */
  profileResource(): HttpResourceRef<unknown> {
    return this.httpService.resource<unknown>(() => ({
      url: CALIBRATION_PROFILE_ENDPOINT,
      context: keepWireCase(),
    }));
  }
}
