import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth-context.tokens';
import { GOLDEN_SET_API_BASE, keepWireCase } from '../../../data-access/calibration-facade';

/** Endpoint of the institutional calibration profile of llm-service (T07). */
export const CALIBRATION_PROFILE_ENDPOINT = `${GOLDEN_SET_API_BASE}/profile`;

/**
 * Data-access service of the golden set profile slice (S12, HU06).
 *
 * llm-service (T07) owns the institutional calibration profile and is called through
 * the Gateway; it answers 409 while no profile is configured (see `isMissingProfile`).
 * The query skips the case converter, so the page reads the answer as T07 sent it,
 * through the tolerant helpers of `calibration-profile.models`. The page explains every
 * failure inline (and shows the 409 as its empty state), so no global toast.
 */
@Injectable({ providedIn: 'root' })
export class CalibrationProfileService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query of the institutional calibration profile. The answer is a free
   * object, so it is returned untouched and normalized by the caller.
   *
   * @returns the raw answer; undefined while it loads.
   */
  profileResource(): HttpResourceRef<unknown> {
    return this.httpService.resource<unknown>(() => ({
      url: CALIBRATION_PROFILE_ENDPOINT,
      context: keepWireCase().set(SKIP_ERROR_TOAST, true),
    }));
  }
}
