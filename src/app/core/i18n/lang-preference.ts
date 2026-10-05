import { LangCode, isSupportedLang } from './i18n.models';

const STORAGE_KEY = 'tpi.lang';

/** Reads the language the user picked in a previous visit, if any. */
export function readStoredLang(): LangCode | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isSupportedLang(value) ? value : null;
  } catch {
    return null;
  }
}

/** Remembers the user's language choice. Storage failures are ignored. */
export function storeLang(lang: LangCode): void {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Storage can be unavailable (private mode, blocked site data): not critical.
  }
}
