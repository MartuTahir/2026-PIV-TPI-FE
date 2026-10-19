import { Injectable, inject, Signal, signal } from '@angular/core';
import { HttpResourceRef } from '@angular/common/http';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import type {
  CreateChatReportPayload,
  ChatReportCreatedResponse,
  ProfessorReportQueueItem,
  ResolveReportPayload,
  ResolveReportResult,
} from './chat-reports.models';

const REPORTS_API = '/notifications/chat';

/**
 * Data-access service for chat message reporting and teacher review.
 */
@Injectable({ providedIn: 'root' })
export class ChatReportsService {
  private readonly http = inject(HttpGenericService);

  /**
   * Submits a report for an offensive or harmful message in a chat channel.
   * Target endpoint: POST /api/notifications/chat/messages/{messageId}/report
   *
   * @param messageId Unique identifier of the message to report.
   * @param payload Closed catalog reason and optional justification comment.
   * @returns Observable emitting the created report incident summary.
   */
  createReport(
    messageId: string,
    payload: CreateChatReportPayload,
  ): Observable<ChatReportCreatedResponse> {
    return this.http.post<ChatReportCreatedResponse, CreateChatReportPayload>(
      `${REPORTS_API}/messages/${messageId}/report`,
      payload,
    );
  }

  /**
   * Declarative Signal-based query for pending reports of a course using httpResource.
   *
   * @param courseId Signal emitting the unique course identifier.
   * @param status Signal emitting the report status filter (defaults to PENDING).
   * @returns HttpResourceRef containing the list of reports.
   */
  getReportsResource(
    courseId: Signal<string | null>,
    status: Signal<string> = signal('PENDING'),
  ): HttpResourceRef<ProfessorReportQueueItem[] | undefined> {
    return this.http.resource<ProfessorReportQueueItem[]>(() => {
      const id = courseId();
      if (!id) {
        return undefined;
      }
      return {
        url: `${REPORTS_API}/professor/courses/${id}/reports?status=${status()}`,
      };
    });
  }

  /**
   * Imperative GET query for reports of a course.
   *
   * @param courseId Course UUID.
   * @param status Status filter (defaults to PENDING).
   * @returns Observable with the report queue items.
   */
  getReports(courseId: string, status = 'PENDING'): Observable<ProfessorReportQueueItem[]> {
    return this.http.get<ProfessorReportQueueItem[]>(
      `${REPORTS_API}/professor/courses/${courseId}/reports`,
      {
        params: { status },
      },
    );
  }

  /**
   * Submits a professor verdict for a reported message incident.
   *
   * @param reportId Unique report identifier.
   * @param payload Verdict payload containing resolution (ACCEPTED / REJECTED) and comment.
   * @returns Observable with the resolution result.
   */
  resolveReport(reportId: string, payload: ResolveReportPayload): Observable<ResolveReportResult> {
    return this.http.patch<ResolveReportResult, ResolveReportPayload>(
      `${REPORTS_API}/professor/reports/${reportId}/resolve`,
      payload,
    );
  }
}
