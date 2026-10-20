import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, Signal, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../../core/interceptors/case-converter.interceptor';
import { CourseAlertRuleView, UpsertCourseAlertRuleRequest } from '../models/course-alerts.model';
import { UserNotification } from '../models/notification.model';

const ALERTS_REQUEST_OPTIONS = {
  context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
};

/**
 * Service managing course alert rules and manual trigger actions for professors.
 * Communicates with backend endpoints under `/api/notifications/courses/{courseId}/alert-rules`.
 */
@Injectable({ providedIn: 'root' })
export class CourseAlertsService {
  private readonly http = inject(HttpGenericService);

  /**
   * Fetches active alert rules for the specified course.
   */
  getRules(courseId: string): Observable<CourseAlertRuleView[]> {
    return this.http.get<CourseAlertRuleView[]>(
      `/notifications/courses/${encodeURIComponent(courseId)}/alert-rules`,
      ALERTS_REQUEST_OPTIONS,
    );
  }

  /**
   * Creates a reactive Signal-based resource watching alert rules for a course.
   */
  createRulesResource(
    courseIdSignal: Signal<string>,
  ): HttpResourceRef<CourseAlertRuleView[] | undefined> {
    return this.http.resource<CourseAlertRuleView[]>(() => {
      const id = courseIdSignal();
      if (!id) {
        return undefined;
      }
      return {
        url: `/notifications/courses/${encodeURIComponent(id)}/alert-rules`,
        context: ALERTS_REQUEST_OPTIONS.context,
      };
    });
  }

  /**
   * Creates or updates an alert rule for a course.
   */
  upsertRule(courseId: string, req: UpsertCourseAlertRuleRequest): Observable<CourseAlertRuleView> {
    return this.http.put<CourseAlertRuleView, UpsertCourseAlertRuleRequest>(
      `/notifications/courses/${encodeURIComponent(courseId)}/alert-rules`,
      req,
      ALERTS_REQUEST_OPTIONS,
    );
  }

  /**
   * Manually triggers an inactivity evaluation and alert dispatch for a course.
   */
  triggerInactivityAlert(courseId: string): Observable<UserNotification> {
    return this.http.post<UserNotification, Record<string, never>>(
      `/notifications/courses/${encodeURIComponent(courseId)}/alert-rules/trigger`,
      {},
      ALERTS_REQUEST_OPTIONS,
    );
  }
}
