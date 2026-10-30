import { DOCUMENT, registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';
import localePt from '@angular/common/locales/pt';
import {
  EnvironmentProviders,
  effect,
  inject,
  isDevMode,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';

import { provideTransloco } from '@jsverse/transloco';

import { DEFAULT_LANG, HTML_LANG, SUPPORTED_LANGS } from './i18n.models';
import { I18nPort } from './i18n.port';
import { readStoredLang, storeLang } from './lang-preference';
import { TranslocoHttpLoader } from './transloco-http.loader';
import { TranslocoI18nAdapter } from './transloco-i18n.adapter';

/**
 * Registers the whole i18n layer. To change translation library, replace the
 * adapter (and the library providers) here; nothing else in the app changes.
 */
export function provideI18n(): EnvironmentProviders {
  // Angular ships `en` built in; `es-AR` must be registered so its pipes and
  // `formatNumber` / `formatDate` can format with `I18nPort.locale`.
  registerLocaleData(localeEsAr, 'es-AR');
  registerLocaleData(localePt, 'pt-BR');
  return makeEnvironmentProviders([
    provideTransloco({
      config: {
        availableLangs: [...SUPPORTED_LANGS],
        defaultLang: DEFAULT_LANG,
        fallbackLang: DEFAULT_LANG,
        reRenderOnLangChange: true,
        missingHandler: { useFallbackTranslation: true },
        prodMode: !isDevMode(),
      },
      loader: TranslocoHttpLoader,
    }),
    { provide: I18nPort, useClass: TranslocoI18nAdapter },
    // Restores the saved language (default otherwise) before the first render,
    // then keeps <html lang> in sync and remembers later user choices.
    provideAppInitializer(() => {
      const i18n = inject(I18nPort);
      const document = inject(DOCUMENT);
      let firstRun = true;

      effect(() => {
        const lang = i18n.lang();
        document.documentElement.lang = HTML_LANG[lang];
        if (!firstRun) storeLang(lang);
        firstRun = false;
      });

      return i18n.setLang(readStoredLang() ?? DEFAULT_LANG);
    }),
  ]);
}
