import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, Signal, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../../core/interceptors/case-converter.interceptor';
import {
  ExternalGroupView,
  TelegramBindCodeResponse,
  UpdateExternalGroupRequest,
} from '../external-groups.model';

/** External-group fields stay snake_case. Case conversion is skipped on purpose. */
const GROUPS_REQUEST_OPTIONS = {
  context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
};

/**
 * Course external groups (Telegram / Discord) and the Telegram bot bind code.
 * Paths live under `/api/notifications/courses/{courseId}/external-groups`.
 */
@Injectable({ providedIn: 'root' })
export class ExternalGroupsService {
  private readonly http = inject(HttpGenericService);

  /** Reactive query for the course's saved group URLs. */
  watch(courseId: Signal<string>): HttpResourceRef<ExternalGroupView | undefined> {
    return this.http.resource<ExternalGroupView>(() => {
      const id = courseId();
      if (!id) {
        return undefined;
      }
      return {
        url: `/notifications/courses/${encodeURIComponent(id)}/external-groups`,
        context: GROUPS_REQUEST_OPTIONS.context,
      };
    });
  }

  /** Replaces the course group URLs. */
  save(courseId: string, update: UpdateExternalGroupRequest): Observable<ExternalGroupView> {
    return this.http.put<ExternalGroupView, UpdateExternalGroupRequest>(
      `/notifications/courses/${encodeURIComponent(courseId)}/external-groups`,
      update,
      GROUPS_REQUEST_OPTIONS,
    );
  }

  /** Asks the backend for a fresh Telegram bind code. */
  createBindCode(courseId: string): Observable<TelegramBindCodeResponse> {
    return this.http.post<TelegramBindCodeResponse, Record<string, never>>(
      `/notifications/courses/${encodeURIComponent(courseId)}/external-groups/telegram/bind-code`,
      {},
      GROUPS_REQUEST_OPTIONS,
    );
  }

  /** Closes the external groups campaign for the course. */
  closeCampaign(courseId: string): Observable<ExternalGroupView> {
    return this.http.post<ExternalGroupView, Record<string, never>>(
      `/notifications/courses/${encodeURIComponent(courseId)}/external-groups/close`,
      {},
      GROUPS_REQUEST_OPTIONS,
    );
  }
}
