export { DEFAULT_LANG, SUPPORTED_LANGS, isSupportedLang } from './i18n.models';
export type { I18nParams, LangCode } from './i18n.models';
export { I18nPort } from './i18n.port';
export {
  BROWSER_LANG,
  detectBrowserSupportedLang,
  readStoredLang,
  resolveActiveLang,
  storeLang,
} from './lang-preference';
export { provideI18n } from './provide-i18n';
export { TPipe } from './t.pipe';
export { withI18n } from './with-i18n';
export type { I18nScope } from './i18n-scopes.generated';
