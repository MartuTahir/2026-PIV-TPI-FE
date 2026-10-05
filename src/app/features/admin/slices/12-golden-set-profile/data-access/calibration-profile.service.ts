import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';

/** Endpoint of the institutional calibration profile facade owned by the Backoffice (#3537). */
export const CALIBRATION_PROFILE_ENDPOINT = '/backoffice/llm/golden-set/profile';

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

  /** Context that keeps the T07 answer exactly as the facade forwards it. */
  private readonly keepWireCase = new HttpContext().set(SKIP_CASE_CONVERSION, true);

  /**
   * Reactive query of the institutional calibration profile. The answer is a free
   * object, so it is returned untouched and normalized by the caller.
   *
   * @returns the raw answer; undefined while it loads and when T07 has no profile (204).
   */
  profileResource(): HttpResourceRef<unknown> {
    return this.httpService.resource<unknown>(() => ({
      url: CALIBRATION_PROFILE_ENDPOINT,
      context: this.keepWireCase,
    }));
  }
}
