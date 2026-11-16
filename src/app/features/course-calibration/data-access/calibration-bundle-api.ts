import { HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { BundleCreated, BundleValidation } from './calibration-bundle.models';
import { coursePath, QUIET_WIRE } from './course-calibration-api';

/**
 * The bundle the teacher's agent builds: download the package that explains it, check the file
 * (nothing is saved) and load it as a draft. The JSON goes out with the casing the agent wrote, so
 * the wire options skip the case converter.
 */
@Injectable({ providedIn: 'root' })
export class CourseCalibrationBundleService {
  private readonly http = inject(HttpGenericService);

  /** The zip the agent reads to build a bundle (`GET /calibration-package`). */
  downloadPackage(courseId: string, challengeId?: string): Observable<Blob> {
    return this.http.getBlob(`${coursePath(courseId)}/calibration-package`, {
      ...QUIET_WIRE,
      params: challengeId ? { challengeId } : undefined,
    });
  }

  /** Checks the bundle and returns its errors and warnings with their paths. Saves nothing. */
  validate(courseId: string, bundle: unknown): Observable<BundleValidation> {
    return this.http.post<BundleValidation>(
      `${coursePath(courseId)}/calibration-bundles:validate`,
      bundle,
      QUIET_WIRE,
    );
  }

  /** Loads the bundle as a draft; the key makes a retry replay the same draft. */
  create(courseId: string, bundle: unknown, idempotencyKey: string): Observable<BundleCreated> {
    return this.http.post<BundleCreated>(`${coursePath(courseId)}/calibration-bundles`, bundle, {
      ...QUIET_WIRE,
      headers: new HttpHeaders({
        'Idempotency-Key': idempotencyKey,
        'X-Request-Id': crypto.randomUUID(),
      }),
    });
  }
}
