import { Injectable, Signal, computed, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { HttpGenericService } from '../../http';
import { TokenStoreService } from '../../services/token-store.service';
import {
  SystemSetting,
  SystemSettingKey,
  SystemSettingValueMap,
  SystemSettings,
  toSystemSettings,
} from './system-settings.models';

/** Endpoint of the system settings owned by the Backoffice (HU19). */
export const SYSTEM_SETTINGS_ENDPOINT = '/backoffice/system-settings';

/**
 * Active system settings (SYS-01..05) for the whole front.
 *
 * The settings load once the user is signed in and stay in memory; nothing has to
 * start them at bootstrap. Until they arrive, or if the request fails, `settings()`
 * answers the defaults, so a consumer such as a format pipe never waits nor breaks.
 */
@Injectable({ providedIn: 'root' })
export class SystemSettingsService {
  private readonly httpService = inject(HttpGenericService);
  private readonly tokenStore = inject(TokenStoreService);

  private readonly settingsResource = this.httpService.resource<SystemSetting[]>(() =>
    this.tokenStore.isAuthenticated() ? SYSTEM_SETTINGS_ENDPOINT : undefined,
  );

  /** Raw list as the backend returned it, for the settings screen (it needs each version). */
  readonly entries: Signal<readonly SystemSetting[]> = computed(() =>
    this.settingsResource.hasValue() ? (this.settingsResource.value() ?? []) : [],
  );

  /** Typed settings, with the default of every key that has not arrived or is invalid. */
  readonly settings: Signal<SystemSettings> = computed(() => toSystemSettings(this.entries()));

  /** Whether the settings came from the backend (false while they are the defaults). */
  readonly isLoaded: Signal<boolean> = computed(() => this.settingsResource.hasValue());

  /** Whether the settings are being fetched (first load or reload). */
  readonly isLoading: Signal<boolean> = computed(() => this.settingsResource.isLoading());

  /** Whether the last fetch failed; `settings()` keeps answering the defaults meanwhile. */
  readonly hasLoadError: Signal<boolean> = computed(
    () => this.settingsResource.status() === 'error',
  );

  /** Fetches the settings again, e.g. after another tab changed them. */
  reload(): void {
    this.settingsResource.reload();
  }

  /**
   * Saves a new value for one setting (ADMIN only) and, when it succeeds, applies it
   * to `settings()` right away, so every screen picks the change up without reloading.
   *
   * @param key setting identifier, e.g. "SYS-03"
   * @param value new value; its type depends on the key
   * @returns the setting with its new version
   */
  update<K extends SystemSettingKey>(
    key: K,
    value: SystemSettingValueMap[K],
  ): Observable<SystemSetting> {
    return this.httpService
      .put<SystemSetting, { value: SystemSettingValueMap[K] }>(
        `${SYSTEM_SETTINGS_ENDPOINT}/${encodeURIComponent(key)}`,
        { value },
      )
      .pipe(tap(updated => this.replaceEntry(updated)));
  }

  private replaceEntry(updated: SystemSetting): void {
    const current = this.entries();
    const next = current.some(entry => entry.key === updated.key)
      ? current.map(entry => (entry.key === updated.key ? updated : entry))
      : [...current, updated];
    this.settingsResource.set(next);
  }
}
