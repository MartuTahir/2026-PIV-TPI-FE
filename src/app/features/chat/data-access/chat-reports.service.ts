import { HttpResourceRef } from '@angular/common/http';
import { Injectable, Signal, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import {
  type ChatReportCreatedResponse,
  type CreateChatReportPayload,
  type ProfessorReportQueueItem,
  type ResolveReportPayload,
  type ResolveReportResult,
  type RetainedIncidentDetailResponse,
  readReportQueue,
} from './chat-reports.models';

const NOTIFICATIONS_CHAT_API = '/notifications/chat';

/**
 * Service orchestrating chat message report operations for students and professors (HU 5/3).
 */
@Injectable({ providedIn: 'root' })
export class ChatReportsService {
  private readonly http = inject(HttpGenericService);

  /**
   * Reports a chat message as inappropriate or violating community guidelines.
   * POST /api/notifications/chat/messages/{messageId}/report
   *
   * @param messageId Identifier of the message being reported.
   * @param payload Reason category and optional contextual comment.
   * @returns Observable with report ID and status.
   */
  createReport(
    messageId: string,
    payload: CreateChatReportPayload,
  ): Observable<ChatReportCreatedResponse> {
    return this.http.post<ChatReportCreatedResponse, CreateChatReportPayload>(
      `${NOTIFICATIONS_CHAT_API}/messages/${messageId}/report`,
      payload,
    );
  }

  /**
   * Declarative reactive resource fetching retained reports/incidents for a course.
   * Automatically re-fetches whenever `courseId` or `status` signal modifies.
   *
   * Calls GET /api/notifications/chat/courses/{courseId}/retained?status=ABIERTO
   * Note: Backend accepts status=ABIERTO or status=RESUELTO (returns 400 on PENDING).
   *
   * @param courseId Reactive course UUID signal.
   * @param status Reactive status filter signal (defaults to ABIERTO).
   * @returns HttpResourceRef with the report list and reactive status.
   */
  getReportsResource(
    courseId: Signal<string | null>,
    status: Signal<string> = signal('ABIERTO'),
  ): HttpResourceRef<ProfessorReportQueueItem[] | undefined> {
    return this.http.resource<ProfessorReportQueueItem[]>(
      () => {
        const id = courseId();
        if (!id) {
          return undefined;
        }
        return {
          url: `${NOTIFICATIONS_CHAT_API}/courses/${id}/retained?status=${status()}`,
        };
      },
      { parse: readReportQueue },
    );
  }

  /**
   * Submits a professor verdict for a reported message incident.
   * PATCH /api/notifications/chat/incidents/{incidentId}/resolve
   * Sends `notes` and `resolutionNotes` matching ResolveChatIncidentRequest.
   *
   * @param incidentId Unique report or incident identifier.
   * @param payload Verdict payload containing resolution and optional notes/comment.
   * @returns Observable with the resolution result.
   */
  resolveReport(
    incidentId: string,
    payload: ResolveReportPayload,
  ): Observable<ResolveReportResult> {
    const notes = payload.notes ?? payload.comment;
    const body: { notes?: string; resolutionNotes?: string } = {
      ...(notes ? { notes, resolutionNotes: notes } : {}),
    };

    return this.http
      .patch<ResolveReportResult, { notes?: string; resolutionNotes?: string }>(
        `${NOTIFICATIONS_CHAT_API}/incidents/${incidentId}/resolve`,
        body,
      )
      .pipe(
        map(res => ({
          ...res,
          incidentId: res.incidentId ?? incidentId,
          reportId: res.reportId ?? res.incidentId ?? incidentId,
          status: res.status ?? 'RESUELTO',
        })),
      );
  }

  /**
   * Retrieves detailed incident view with retained origin and surrounding context messages.
   * GET /api/notifications/chat/courses/{courseId}/retained/{incidentId}
   *
   * @param courseId Associated course UUID.
   * @param incidentId Associated incident UUID.
   * @returns Observable with detailed retained incident response.
   */
  getIncidentDetail(
    courseId: string,
    incidentId: string,
  ): Observable<RetainedIncidentDetailResponse> {
    return this.http.get<RetainedIncidentDetailResponse>(
      `${NOTIFICATIONS_CHAT_API}/courses/${courseId}/retained/${incidentId}`,
    );
  }
}
