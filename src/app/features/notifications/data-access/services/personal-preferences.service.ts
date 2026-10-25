import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../../core/interceptors/case-converter.interceptor';
import {
  DiscordUserCallbackRequest,
  DiscordUserOAuthResponse,
  TelegramBindCodeResponse,
  UpdatePersonalPreferencesRequest,
  UserExternalAccountView,
} from '../models/personal-preferences.model';

const ACCOUNT_REQUEST_OPTIONS = {
  context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
};

/**
 * Personal 1:1 Telegram and Discord accounts and category preferences.
 * Paths live under `/api/notifications/users/me/external-account`.
 * Bodies stay snake_case to match the Jackson wire.
 */
@Injectable({ providedIn: 'root' })
export class PersonalPreferencesService {
  private readonly http = inject(HttpGenericService);

  getPreferences(): Observable<UserExternalAccountView> {
    return this.http.get<UserExternalAccountView>(
      '/notifications/users/me/external-account',
      ACCOUNT_REQUEST_OPTIONS,
    );
  }

  createPreferencesResource(): HttpResourceRef<UserExternalAccountView | undefined> {
    return this.http.resource<UserExternalAccountView>(() => ({
      url: '/notifications/users/me/external-account',
      context: ACCOUNT_REQUEST_OPTIONS.context,
    }));
  }

  generateTelegramBindCode(): Observable<TelegramBindCodeResponse> {
    return this.http.post<TelegramBindCodeResponse, Record<string, never>>(
      '/notifications/users/me/external-account/telegram/bind-code',
      {},
      ACCOUNT_REQUEST_OPTIONS,
    );
  }

  issueDiscordOAuth(): Observable<DiscordUserOAuthResponse> {
    return this.http.post<DiscordUserOAuthResponse, Record<string, never>>(
      '/notifications/users/me/external-account/discord/oauth',
      {},
      ACCOUNT_REQUEST_OPTIONS,
    );
  }

  confirmDiscordOAuth(request: DiscordUserCallbackRequest): Observable<UserExternalAccountView> {
    return this.http.put<UserExternalAccountView, DiscordUserCallbackRequest>(
      '/notifications/users/me/external-account/discord/callback',
      request,
      ACCOUNT_REQUEST_OPTIONS,
    );
  }

  updatePreferences(req: UpdatePersonalPreferencesRequest): Observable<UserExternalAccountView> {
    return this.http.put<UserExternalAccountView, UpdatePersonalPreferencesRequest>(
      '/notifications/users/me/external-account/preferences',
      req,
      ACCOUNT_REQUEST_OPTIONS,
    );
  }

  unlinkTelegram(): Observable<void> {
    return this.http.delete<void>(
      '/notifications/users/me/external-account/telegram',
      ACCOUNT_REQUEST_OPTIONS,
    );
  }

  unlinkDiscord(): Observable<void> {
    return this.http.delete<void>(
      '/notifications/users/me/external-account/discord',
      ACCOUNT_REQUEST_OPTIONS,
    );
  }
}
