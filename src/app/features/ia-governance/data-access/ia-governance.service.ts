import { inject, Injectable } from '@angular/core';
import { HttpResourceRef } from '@angular/common/http';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { skipErrorToast } from '../../../core/interceptors/auth.interceptor';
import {
  CourseCalibration,
  GovernanceAlertsQuery,
  IaGovernanceAlertsResponse,
} from './ia-governance.models';

/**
 * Root of the AI-governance surface of notifications-service. The gateway
 * derives it from the repository name (tpi-notifications -> notifications-service
 * -> /api/notifications/**), so every path of this domain hangs off it.
 */
const ALERTS_PATH = '/notifications/ia-governance/alerts';

/** Read of a course's projected calibration state. */
const CALIBRATION_PATH = '/notifications/admin/courses';

/**
 * Name of the course filter on the wire.
 *
 * Snake case, like every contract of this platform. The case-converting
 * interceptor only rewrites request and response bodies, so a query parameter
 * travels exactly as it is written here and has to carry its own casing.
 */
const COURSE_FILTER = 'course_id';

/**
 * Data access for the AI-governance console (G02 HU2/6, T06).
 *
 * Both resources are created from the caller's injection context so they are
 * destroyed with the page that owns them; the service itself holds no query
 * state, which keeps a stale filter from surviving a navigation.
 */
@Injectable({ providedIn: 'root' })
export class IaGovernanceService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query over the alerts visible to the caller, newest first. The alerts page shows a
   * failure in its own callout (a 403 included), so the global toast is skipped.
   *
   * @param query request parameters; re-reading any signal inside it re-fetches.
   * @returns the alerts resource.
   */
  alertsResource(
    query: () => GovernanceAlertsQuery,
  ): HttpResourceRef<IaGovernanceAlertsResponse | undefined> {
    return this.httpService.resource<IaGovernanceAlertsResponse>(() => {
      const { page, size, courseId } = query();
      const params: Record<string, string | number> = { page, size };
      if (courseId) {
        params[COURSE_FILTER] = courseId;
      }
      return { url: ALERTS_PATH, params, context: skipErrorToast() };
    });
  }

  /**
   * Reactive query over the projected calibration state of one course. The calibration page
   * explains every failure itself (the expected 404 "no data yet" and the 403 included), so the
   * global toast is skipped.
   *
   * @param courseId course to read; a null value leaves the resource idle.
   * @returns the calibration resource.
   */
  calibrationResource(
    courseId: () => string | null,
  ): HttpResourceRef<CourseCalibration | undefined> {
    return this.httpService.resource<CourseCalibration>(() => {
      const id = courseId();
      return id
        ? { url: `${CALIBRATION_PATH}/${id}/calibration-status`, context: skipErrorToast() }
        : undefined;
    });
  }

  /**
   * Marks one alert as read, which is what CA3 requires when the recipient
   * opens the calibration console.
   *
   * @param alertId alert to mark.
   * The global error toast is skipped: the only caller, the alerts page, shows its own banner
   * and toast with a text that never carries the backend detail.
   *
   * @returns an observable completing when the backend answers 204.
   */
  markAlertAsRead(alertId: string): Observable<void> {
    return this.httpService.patch<void>(
      `${ALERTS_PATH}/${alertId}/read`,
      {},
      { context: skipErrorToast() },
    );
  }
}
