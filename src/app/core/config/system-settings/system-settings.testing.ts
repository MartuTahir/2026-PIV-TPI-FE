import { Provider, WritableSignal, signal } from '@angular/core';
import { Observable, of } from 'rxjs';

import {
  DEFAULT_SYSTEM_SETTINGS,
  SystemSetting,
  SystemSettingKey,
  SystemSettingValueMap,
  SystemSettings,
  TypedSystemSetting,
} from './system-settings.models';
import { SystemSettingsService } from './system-settings.service';

/** Stand-in for `SystemSettingsService` in specs: no HTTP, settings set by hand. */
export interface SystemSettingsStub extends Pick<
  SystemSettingsService,
  'reload' | 'update'
> {
  /** Writable so a spec can change the settings and check that its subject reacts. */
  settings: WritableSignal<SystemSettings>;
  /** Writable so a spec can set the versions a settings screen shows. */
  entries: WritableSignal<readonly SystemSetting[]>;
  /** Writable so a spec can show the loading and error states. */
  isLoaded: WritableSignal<boolean>;
  isLoading: WritableSignal<boolean>;
  hasLoadError: WritableSignal<boolean>;
}

/**
 * Builds a stub that answers the defaults merged with `overrides`, and `entries` as the raw
 * list. `update` applies the value to `settings` and to `entries`, answering it with the next
 * version of that key (1 when the key was not in `entries`).
 */
export function createSystemSettingsStub(
  overrides: Partial<SystemSettings> = {},
  initialEntries: readonly SystemSetting[] = [],
): SystemSettingsStub {
  const settings = signal<SystemSettings>({ ...DEFAULT_SYSTEM_SETTINGS, ...overrides });
  const entries = signal<readonly SystemSetting[]>(initialEntries);
  const fieldByKey: Record<SystemSettingKey, keyof SystemSettings> = {
    'SYS-01': 'language',
    'SYS-02': 'timeZone',
    'SYS-03': 'dateTimeFormat',
    'SYS-04': 'numberLocale',
    'SYS-05': 'reportLimits',
  };

  return {
    settings,
    entries,
    isLoaded: signal(true),
    isLoading: signal(false),
    hasLoadError: signal(false),
    reload: () => undefined,
    update: <K extends SystemSettingKey>(
      key: K,
      value: SystemSettingValueMap[K],
    ): Observable<TypedSystemSetting<K>> => {
      const held = entries().find(entry => entry.key === key);
      const updated: TypedSystemSetting<K> = { key, value, version: (held?.version ?? 0) + 1 };
      settings.update(current => ({ ...current, [fieldByKey[key]]: value }));
      entries.update(current =>
        held ? current.map(entry => (entry.key === key ? updated : entry)) : [...current, updated],
      );
      return of(updated);
    },
  };
}

/** Provides `createSystemSettingsStub(overrides, entries)` in place of the real service. */
export function provideSystemSettingsTesting(
  overrides: Partial<SystemSettings> = {},
  entries: readonly SystemSetting[] = [],
): Provider {
  return { provide: SystemSettingsService, useValue: createSystemSettingsStub(overrides, entries) };
}
