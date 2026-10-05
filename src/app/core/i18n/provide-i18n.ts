import {
  EnvironmentProviders,
  inject,
  isDevMode,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';

import { provideTransloco } from '@jsverse/transloco';

import { DEFAULT_LANG, SUPPORTED_LANGS } from './i18n.models';
import { I18nPort } from './i18n.port';
import { TranslocoHttpLoader } from './transloco-http.loader';
import { TranslocoI18nAdapter } from './transloco-i18n.adapter';

/**
 * Registers the whole i18n layer. To change translation library, replace the
 * adapter (and the library providers) here; nothing else in the app changes.
 */
export function provideI18n(): EnvironmentProviders {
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
    // Preloads the default dictionary before the first render.
    provideAppInitializer(() => inject(I18nPort).setLang(DEFAULT_LANG)),
  ]);
}
