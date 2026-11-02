import {
  BROWSER_LANG,
  I18nPort,
  LangCode,
  detectBrowserSupportedLang,
  isSupportedLang,
  readStoredLang,
} from '../../i18n';
import {
  EnvironmentProviders,
  computed,
  effect,
  inject,
  provideAppInitializer,
  untracked,
} from '@angular/core';

import { SystemSettingsService } from './system-settings.service';

/**
 * Makes the system language (SYS-01) the language of the app for whoever has not picked one.
 *
 * Precedence: the person's pick (`tpi.lang`, saved by the navbar switcher, or still loading in
 * `I18nPort.pendingLang`) > browser's supported language > SYS-01 > `es`. A pick that fails to load
 * is forgotten, so SYS-01 applies again.
 * The settings only load once signed in, so before that the app keeps the default. SYS-01 is
 * applied with `setLang()`, which does not remember it: the person keeps following the system
 * until they pick a language themselves. It runs again only when the system language changes,
 * so a reload of the settings with the same value never switches the language under anyone.
 *
 * SYS-01 also acts as the fallback language for missing translations via `i18n.setDefaultLang()`.
 */
export function provideSystemLanguage(): EnvironmentProviders {
  return provideAppInitializer(() => {
    const i18n = inject(I18nPort);
    const settingsService = inject(SystemSettingsService);
    const getBrowserLang: () => LangCode | null =
      inject(BROWSER_LANG, { optional: true }) ??
      ((): LangCode | null => detectBrowserSupportedLang());

    /** SYS-01 once it came from the backend; null while the settings are the defaults or invalid. */
    const systemLanguage = computed(() => {
      if (!settingsService.isLoaded()) return null;
      const lang = settingsService.settings().language;
      return isSupportedLang(lang) ? lang : null;
    });

    effect(() => {
      const language = systemLanguage();
      // Tracked: a pick still downloading hides SYS-01, and when it fails this runs again.
      const picking = i18n.pendingLang();
      if (language === null || picking !== null) return;
      // Untracked: a later language change (the person's pick, the settings preview) must not
      // run this again and bring SYS-01 back over it.
      untracked(() => {
        void i18n.setDefaultLang(language).catch(() => undefined);

        if (readStoredLang() !== null || getBrowserLang() !== null || i18n.lang() === language) {
          return;
        }
        // A dictionary that fails to load leaves the current language, which still works.
        void i18n.setLang(language).catch(() => undefined);
      });
    });
  });
}
