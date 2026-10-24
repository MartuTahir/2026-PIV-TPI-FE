import { HttpResourceRef } from '@angular/common/http';
import { Injectable, Signal, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import {
  DiscordBotCallbackRequest,
  DiscordBotInviteResponse,
  DiscordGuildChannelsResponse,
  ExternalGroupView,
  TelegramBindCodeResponse,
  UpdateExternalGroupRequest,
} from '../external-groups.model';

/**
 * Course external groups (Telegram / Discord), Telegram bind-code, Discord bot invite
 * and campaign lifecycle. Paths live under `/api/notifications/courses/{courseId}/external-groups`.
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
      return `/notifications/courses/${encodeURIComponent(id)}/external-groups`;
    });
  }

  /** Replaces the course group URLs and Discord channel. */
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

  /** One-time Discord OAuth URL that adds the faculty bot to a server. */
  issueDiscordInvite(courseId: string): Observable<DiscordBotInviteResponse> {
    return this.http.post<DiscordBotInviteResponse, Record<string, never>>(
      `/notifications/courses/${encodeURIComponent(courseId)}/external-groups/discord/invite`,
      {},
    );
  }

  /** Stores the guild Discord returned after the professor invited the bot. */
  confirmDiscordInvite(
    courseId: string,
    request: DiscordBotCallbackRequest,
  ): Observable<ExternalGroupView> {
    return this.http.put<ExternalGroupView, DiscordBotCallbackRequest>(
      `/notifications/courses/${encodeURIComponent(courseId)}/external-groups/discord/callback`,
      request,
    );
  }

  /** Text channels the faculty bot can see in the course guild. */
  listDiscordChannels(courseId: string): Observable<DiscordGuildChannelsResponse> {
    return this.http.get<DiscordGuildChannelsResponse>(
      `/notifications/courses/${encodeURIComponent(courseId)}/external-groups/discord/channels`,
    );
  }

  /** Pauses the course groups. Nothing is deleted. */
  closeCampaign(courseId: string): Observable<ExternalGroupView> {
    return this.http.post<ExternalGroupView, Record<string, never>>(
      `/notifications/courses/${encodeURIComponent(courseId)}/external-groups/close`,
      {},
    );
  }

  /** Reactivates a paused campaign with the saved groups. */
  reopenCampaign(courseId: string): Observable<ExternalGroupView> {
    return this.http.post<ExternalGroupView, Record<string, never>>(
      `/notifications/courses/${encodeURIComponent(courseId)}/external-groups/reopen`,
      {},
    );
  }

  /** Says goodbye in the groups and deletes the course configuration. */
  purge(courseId: string): Observable<ExternalGroupView> {
    return this.http.delete<ExternalGroupView>(
      `/notifications/courses/${encodeURIComponent(courseId)}/external-groups`,
    );
  }
}
