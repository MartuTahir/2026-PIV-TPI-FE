import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, Signal, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { TeacherPanelResponse } from '../../../data-access/reports.models';
import { SKIP_ADMIN_ERROR_NOTIFICATION } from '../../08-resilience-error-api';
import {
  ALERT_THRESHOLDS_ENDPOINT,
  ALERTS_ENDPOINT,
  Alert,
  AlertPage,
  AlertPageQuery,
  AlertSummary,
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
   * The Backoffice reads it in the background for its counters and the overview block, which shows
   * a failure itself, so it raises no global toast.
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
      return {
        url: query ? `${ALERTS_ENDPOINT}?${query}` : ALERTS_ENDPOINT,
        context: skipErrorToast(),
      };
    });
  }

  /** Reads only the visible history window; hidden tabs do not issue requests. */
  alertsPage(
    query: Signal<AlertPageQuery>,
    enabled: Signal<boolean>,
  ): HttpResourceRef<AlertPage<Alert> | undefined> {
    return this.historyPage<Alert>(ALERTS_ENDPOINT, query, enabled);
  }

  /** Reads a bounded manual history window. */
  manualAlertsPage(
    query: Signal<AlertPageQuery>,
    enabled: Signal<boolean>,
  ): HttpResourceRef<AlertPage<ManualAlert> | undefined> {
    return this.historyPage<ManualAlert>(MANUAL_ALERTS_ENDPOINT, query, enabled);
  }

  /** Database counts, independent of the current page or filters. */
  summaryResource(): HttpResourceRef<AlertSummary | undefined> {
    return this.http.resource<AlertSummary>(() => `${ALERTS_ENDPOINT}/summary`);
  }

  private historyPage<T>(
    endpoint: string,
    query: Signal<AlertPageQuery>,
    enabled: Signal<boolean>,
  ): HttpResourceRef<AlertPage<T> | undefined> {
    return this.http.resource<AlertPage<T>>(() => {
      if (!enabled()) return undefined;
      const value = query();
      const params = new URLSearchParams({ page: String(value.page), size: String(value.size) });
      if (value.status) params.set('status', value.status);
      if (value.courseId) params.set('courseId', value.courseId);
      if (value.platform) params.set('platform', 'true');
      if (value.q) params.set('q', value.q);
      value.indicators?.forEach(indicator => params.append('indicators', indicator));
      value.courses?.forEach(course => params.append('courses', course));
      if (value.globalMatch) params.set('globalMatch', 'true');
      return `${endpoint}/page?${params}`;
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

  /** Logically removes a monitoring alert, preserving its record on the server. */
  deleteAlert(id: string): Observable<void> {
    return this.http.delete<void>(`${ALERTS_ENDPOINT}/${encodeURIComponent(id)}`, {
      context: new HttpContext()
        .set(SKIP_ERROR_TOAST, true)
        .set(SKIP_ADMIN_ERROR_NOTIFICATION, true),
    });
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
