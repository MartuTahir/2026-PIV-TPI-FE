import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, Signal, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { TeacherPanelResponse } from '../../../data-access/reports.models';
import {
  ALERT_THRESHOLDS_ENDPOINT,
  ALERTS_ENDPOINT,
  Alert,
  AlertNotificationRequest,
  AlertStatus,
  AlertThreshold,
  AlertThresholdRequest,
  MANUAL_ALERTS_ENDPOINT,
  ManualAlert,
  ManualAlertRequest,
} from './alerts.models';

/**
 * Service managing alert thresholds configuration and internal reporting alerts (HU14 / 14-T3).
 * Reserved strictly to platform administrators (ADMIN).
 */
@Injectable({ providedIn: 'root' })
export class AlertsService {
  private readonly http = inject(HttpGenericService);

  /**
   * Reactive resource to list alert thresholds, optionally filtered by course identifier.
   *
   * @param courseId optional signal providing the course filter.
   * @param enabled false when the account cannot read the thresholds: nothing is requested.
   */
  thresholdsResource(
    courseId?: Signal<string | null>,
    enabled = true,
  ): HttpResourceRef<AlertThreshold[] | undefined> {
    return this.http.resource<AlertThreshold[]>(() => {
      if (!enabled) return undefined;
      const course = courseId?.();
      return course
        ? `${ALERT_THRESHOLDS_ENDPOINT}?courseId=${encodeURIComponent(course)}`
        : ALERT_THRESHOLDS_ENDPOINT;
    });
  }

  /**
   * Reactive resource to list internal alerts, optionally filtered by status and course identifier.
   *
   * @param status optional signal providing the alert status filter.
   * @param courseId optional signal providing the course filter.
   */
  alertsResource(
    status?: Signal<AlertStatus | null>,
    courseId?: Signal<string | null>,
  ): HttpResourceRef<Alert[] | undefined> {
    return this.http.resource<Alert[]>(() => {
      const params = new URLSearchParams();
      const currentStatus = status?.();
      const currentCourse = courseId?.();

      if (currentStatus) {
        params.set('status', currentStatus);
      }
      if (currentCourse) {
        params.set('courseId', currentCourse);
      }

      const query = params.toString();
      return query ? `${ALERTS_ENDPOINT}?${query}` : ALERTS_ENDPOINT;
    });
  }

  /**
   * Creates a new alert threshold.
   *
   * @param request threshold payload.
   */
  createThreshold(request: AlertThresholdRequest): Observable<AlertThreshold> {
    return this.http.post<AlertThreshold, AlertThresholdRequest>(
      ALERT_THRESHOLDS_ENDPOINT,
      request,
    );
  }

  /**
   * Updates an existing alert threshold.
   *
   * @param id threshold unique identifier.
   * @param request updated threshold payload.
   */
  updateThreshold(id: string, request: AlertThresholdRequest): Observable<AlertThreshold> {
    return this.http.put<AlertThreshold, AlertThresholdRequest>(
      `${ALERT_THRESHOLDS_ENDPOINT}/${id}`,
      request,
    );
  }

  /**
   * Deletes an alert threshold by ID.
   *
   * @param id threshold unique identifier.
   */
  deleteThreshold(id: string): Observable<void> {
    return this.http.delete<void>(`${ALERT_THRESHOLDS_ENDPOINT}/${id}`);
  }

  /**
   * Dispatches manual notification to students affected by an active alert (HU23 / S3-28 / S3-30).
   *
   * @param id alert unique identifier.
   * @param request optional notification request with target student IDs and custom reason.
   */
  notifyAlert(id: string, request?: AlertNotificationRequest): Observable<Alert> {
    return this.http.post<Alert, AlertNotificationRequest>(
      `${ALERTS_ENDPOINT}/${id}/notify`,
      request ?? {},
      { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
    );
  }

  /**
   * Creates a manual alert and sends one notice per recipient (#11865). The same key on a retry
   * makes the backend return the stored alert instead of sending the notices again.
   *
   * @param request course, title, message and recipients.
   * @param idempotencyKey one key per drawer session.
   */
  createManualAlert(request: ManualAlertRequest, idempotencyKey: string): Observable<ManualAlert> {
    return this.http.post<ManualAlert, ManualAlertRequest>(MANUAL_ALERTS_ENDPOINT, request, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  }

  /** Every manual alert the admin can see, newest first (#11865). */
  manualAlertsResource(): HttpResourceRef<ManualAlert[] | undefined> {
    return this.http.resource<ManualAlert[]>(() => MANUAL_ALERTS_ENDPOINT);
  }

  /**
   * Students of the chosen course, from its teacher panel; nothing is read while no course is set.
   *
   * @param courseId signal with the course picked in the manual alert drawer.
   */
  courseStudentsResource(
    courseId: Signal<string>,
  ): HttpResourceRef<TeacherPanelResponse | undefined> {
    return this.http.resource<TeacherPanelResponse>(() => {
      const course = courseId();
      return course
        ? `/backoffice/reports/courses/${encodeURIComponent(course)}/teacher`
        : undefined;
    });
  }
}
