import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import {
  DiscordUserCallbackRequest,
  DiscordUserOAuthResponse,
  TelegramBindCodeResponse,
  UpdatePersonalPreferencesRequest,
  UserExternalAccountView,
} from '../models/personal-preferences.model';

/**
 * Personal 1:1 Telegram and Discord accounts and category preferences.
 * Paths live under `/api/notifications/users/me/external-account`.
 */
@Injectable({ providedIn: 'root' })
export class PersonalPreferencesService {
  private readonly http = inject(HttpGenericService);

  getPreferences(): Observable<UserExternalAccountView> {
    return this.http.get<UserExternalAccountView>('/notifications/users/me/external-account');
  }

  createPreferencesResource(): HttpResourceRef<UserExternalAccountView | undefined> {
    return this.http.resource<UserExternalAccountView>(
      () => '/notifications/users/me/external-account',
    );
  }

  generateTelegramBindCode(): Observable<TelegramBindCodeResponse> {
    return this.http.post<TelegramBindCodeResponse, Record<string, never>>(
      '/notifications/users/me/external-account/telegram/bind-code',
      {},
    );
  }

  issueDiscordOAuth(): Observable<DiscordUserOAuthResponse> {
    return this.http.post<DiscordUserOAuthResponse, Record<string, never>>(
      '/notifications/users/me/external-account/discord/oauth',
      {},
    );
  }

  confirmDiscordOAuth(request: DiscordUserCallbackRequest): Observable<UserExternalAccountView> {
    return this.http.put<UserExternalAccountView, DiscordUserCallbackRequest>(
      '/notifications/users/me/external-account/discord/callback',
      request,
    );
  }

  updatePreferences(req: UpdatePersonalPreferencesRequest): Observable<UserExternalAccountView> {
    return this.http.put<UserExternalAccountView, UpdatePersonalPreferencesRequest>(
      '/notifications/users/me/external-account/preferences',
      req,
    );
  }

  unlinkTelegram(): Observable<void> {
    return this.http.delete<void>('/notifications/users/me/external-account/telegram');
  }

  unlinkDiscord(): Observable<void> {
    return this.http.delete<void>('/notifications/users/me/external-account/discord');
  }
}
