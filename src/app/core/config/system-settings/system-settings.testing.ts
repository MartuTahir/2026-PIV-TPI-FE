import { Provider, WritableSignal, computed, signal } from '@angular/core';
import { Observable, of } from 'rxjs';

import {
  DEFAULT_SYSTEM_SETTINGS,
  SystemSetting,
  SystemSettingKey,
  SystemSettingValueMap,
  SystemSettings,
} from './system-settings.models';
import { SystemSettingsService } from './system-settings.service';

/** Stand-in for `SystemSettingsService` in specs: no HTTP, settings set by hand. */
export interface SystemSettingsStub extends Pick<
  SystemSettingsService,
  'entries' | 'reload' | 'update'
> {
  /** Writable so a spec can change the settings and check that its subject reacts. */
  settings: WritableSignal<SystemSettings>;
  /** Writable so a spec can show the loading and error states. */
  isLoaded: WritableSignal<boolean>;
  isLoading: WritableSignal<boolean>;
  hasLoadError: WritableSignal<boolean>;
}

/**
 * Builds a stub that answers the defaults merged with `overrides`.
 * `update` applies the value to `settings` and answers it as version 1.
 */
export function createSystemSettingsStub(
  overrides: Partial<SystemSettings> = {},
): SystemSettingsStub {
  const settings = signal<SystemSettings>({ ...DEFAULT_SYSTEM_SETTINGS, ...overrides });
  const fieldByKey: Record<SystemSettingKey, keyof SystemSettings> = {
    'SYS-01': 'language',
    'SYS-02': 'timeZone',
    'SYS-03': 'dateTimeFormat',
    'SYS-04': 'numberLocale',
    'SYS-05': 'reportLimits',
  };

  return {
    settings,
    entries: computed(() => []),
    isLoaded: signal(true),
    isLoading: signal(false),
    hasLoadError: signal(false),
    reload: () => undefined,
    update: <K extends SystemSettingKey>(
      key: K,
      value: SystemSettingValueMap[K],
    ): Observable<SystemSetting> => {
      settings.update(current => ({ ...current, [fieldByKey[key]]: value }));
      return of({ key, value, version: 1 });
    },
  };
}

/** Provides `createSystemSettingsStub(overrides)` in place of the real service. */
export function provideSystemSettingsTesting(overrides: Partial<SystemSettings> = {}): Provider {
  return { provide: SystemSettingsService, useValue: createSystemSettingsStub(overrides) };
}
