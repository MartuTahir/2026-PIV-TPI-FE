import { HttpResourceRef } from '@angular/common/http';
import { Injectable, Signal, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import {
  ExternalGroupView,
  TelegramBindCodeResponse,
  UpdateExternalGroupRequest,
} from '../external-groups.model';

/**
 * Course external groups (Telegram / Discord) and the Telegram bot bind code.
 * Paths live under `/api/notifications/courses/{courseId}`.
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
      };
    });
  }

  /** Replaces the course group URLs. */
  save(courseId: string, update: UpdateExternalGroupRequest): Observable<ExternalGroupView> {
    return this.http.put<ExternalGroupView, UpdateExternalGroupRequest>(
      `/notifications/courses/${encodeURIComponent(courseId)}/external-groups`,
      update,
    );
  }

  /** Asks the backend for a fresh Telegram bind code. */
  createBindCode(courseId: string): Observable<TelegramBindCodeResponse> {
    return this.http.post<TelegramBindCodeResponse, Record<string, never>>(
      `/notifications/courses/${encodeURIComponent(courseId)}/external-groups/telegram/bind-code`,
      {},
    );
  }
}
