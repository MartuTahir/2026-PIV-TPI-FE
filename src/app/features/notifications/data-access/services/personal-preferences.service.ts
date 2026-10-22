import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../../core/interceptors/case-converter.interceptor';
import {
  TelegramBindCodeResponse,
  UpdatePersonalPreferencesRequest,
  UserExternalAccountView,
} from '../models/personal-preferences.model';

const PREFERENCES_REQUEST_OPTIONS = {
  context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
};

/**
 * Service managing user 1:1 personal notification channel accounts and preferences.
 * Communicates with backend endpoints under `/api/notifications/users/me/external-account`.
 */
@Injectable({ providedIn: 'root' })
export class PersonalPreferencesService {
  private readonly http = inject(HttpGenericService);

  /**
   * Fetches the user's personal external notification account setup.
   */
  getPreferences(): Observable<UserExternalAccountView> {
    return this.http.get<UserExternalAccountView>(
      '/notifications/users/me/external-account',
      PREFERENCES_REQUEST_OPTIONS,
    );
  }

  /**
   * Creates a reactive Signal-based resource for user personal notification preferences.
   */
  createPreferencesResource(): HttpResourceRef<UserExternalAccountView | undefined> {
    return this.http.resource<UserExternalAccountView>(() => ({
      url: '/notifications/users/me/external-account',
      context: PREFERENCES_REQUEST_OPTIONS.context,
    }));
  }

  /**
   * Requests a single-use Telegram deep-link bind code for private nominal 1:1 notifications.
   */
  generateTelegramBindCode(): Observable<TelegramBindCodeResponse> {
    return this.http.post<TelegramBindCodeResponse, Record<string, never>>(
      '/notifications/users/me/external-account/telegram/bind-code',
      {},
      PREFERENCES_REQUEST_OPTIONS,
    );
  }

  /**
   * Updates personal notification preferences (Discord webhook and category matrix).
   */
  updatePreferences(req: UpdatePersonalPreferencesRequest): Observable<UserExternalAccountView> {
    return this.http.put<UserExternalAccountView, UpdatePersonalPreferencesRequest>(
      '/notifications/users/me/external-account/preferences',
      req,
      PREFERENCES_REQUEST_OPTIONS,
    );
  }

  /**
   * Disconnects the user's personal Telegram account.
   */
  unlinkTelegram(): Observable<void> {
    return this.http.delete<void>(
      '/notifications/users/me/external-account/telegram',
      PREFERENCES_REQUEST_OPTIONS,
    );
  }

  /**
   * Disconnects the user's personal Discord webhook.
   */
  unlinkDiscord(): Observable<void> {
    return this.http.delete<void>(
      '/notifications/users/me/external-account/discord',
      PREFERENCES_REQUEST_OPTIONS,
    );
  }
}
