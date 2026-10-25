import { Signal, computed } from '@angular/core';

import { HTML_LANG, I18nParams, LangCode } from './i18n.models';

/**
 * Translation layer contract. The rest of the app depends on this class only;
 * the concrete library lives behind an adapter, so swapping it means writing a
 * new adapter and changing one provider in `provideI18n()`.
 */
export abstract class I18nPort {
  /** Active language. */
  abstract readonly lang: Signal<LangCode>;

  /** Languages that can be selected. */
  abstract readonly availableLangs: readonly LangCode[];

  /**
   * Locale of the active language (`es-AR`, `en`), to format numbers and dates with
   * `formatNumber`, `formatDate` or `Intl` so they follow the language the user picked.
   */
  readonly locale: Signal<string> = computed(() => HTML_LANG[this.lang()]);

  /**
   * Loads the dictionary for `lang` and, once ready, makes it the active
   * language (so the UI never renders raw keys while it downloads).
   */
  abstract setLang(lang: LangCode): Promise<void>;

  /**
   * Translates `key` in the active language. Returns `key` when missing. Called inside a
   * `computed` or `effect`, it makes that computation depend on the language, so it runs again
   * when the person switches it.
   */
  abstract t(key: string, params?: I18nParams): string;

  /** Reactive translation: re-evaluates when the language or dictionary changes. */
  abstract translate(key: string, params?: I18nParams): Signal<string>;

  /** Whether `key` has a translation in the active language. */
  abstract has(key: string): boolean;
}
