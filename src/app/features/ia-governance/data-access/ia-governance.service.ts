import { inject, Injectable } from '@angular/core';
import { HttpResourceRef } from '@angular/common/http';

import { HttpGenericService } from '../../../core/http';
import { CourseCalibration } from './ia-governance.models';

/**
 * Read of a course's projected calibration state, on the AI-governance surface of
 * notifications-service (the gateway routes /api/notifications/** to it).
 */
const CALIBRATION_PATH = '/notifications/admin/courses';

/**
 * Data access for the AI-governance console (G02 HU2/6, T06).
 *
 * The resource is created from the caller's injection context so it is destroyed
 * with the page that owns it; the service itself holds no query state.
 */
@Injectable({ providedIn: 'root' })
export class IaGovernanceService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query over the projected calibration state of one course.
   *
   * @param courseId course to read; a null value leaves the resource idle.
   * @returns the calibration resource.
   */
  calibrationResource(
    courseId: () => string | null,
  ): HttpResourceRef<CourseCalibration | undefined> {
    return this.httpService.resource<CourseCalibration>(() => {
      const id = courseId();
      return id ? `${CALIBRATION_PATH}/${id}/calibration-status` : undefined;
    });
  }
}
