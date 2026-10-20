import { HttpResourceRef } from '@angular/common/http';
import { Injectable, Signal, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import type {
  ChatReportCreatedResponse,
  CreateChatReportPayload,
  ProfessorReportQueueItem,
  ResolveReportPayload,
  ResolveReportResult,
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
   * Declarative reactive resource fetching reported messages for a course.
   * Automatically re-fetches whenever `courseId` or `status` signal modifies.
   *
   * @param courseId Reactive course UUID signal.
   * @param status Reactive status filter signal (defaults to PENDING).
   * @returns HttpResourceRef with the report list and reactive status.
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
        url: `${NOTIFICATIONS_CHAT_API}/professor/courses/${id}/reports?status=${status()}`,
      };
    });
  }

  /**
   * Submits a professor verdict for a reported message incident.
   * PATCH /api/notifications/chat/incidents/{incidentId}/resolve
   * Sends both `resolution` and `notes`/`resolutionNotes` to maintain compatibility with backend contracts.
   *
   * @param incidentId Unique report or incident identifier.
   * @param payload Verdict payload containing resolution (ACCEPTED / REJECTED) and comment.
   * @returns Observable with the resolution result.
   */
  resolveReport(
    incidentId: string,
    payload: ResolveReportPayload,
  ): Observable<ResolveReportResult> {
    const body: ResolveReportPayload = {
      resolution: payload.resolution,
      comment: payload.comment,
      notes: payload.notes ?? payload.comment,
      resolutionNotes: payload.resolutionNotes ?? payload.comment,
    };
    return this.http.patch<ResolveReportResult, ResolveReportPayload>(
      `${NOTIFICATIONS_CHAT_API}/incidents/${incidentId}/resolve`,
      body,
    );
  }
}
