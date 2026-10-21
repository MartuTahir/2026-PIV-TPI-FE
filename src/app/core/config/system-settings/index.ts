export {
  DEFAULT_SYSTEM_SETTINGS,
  INSTITUTIONAL_DOMAIN_PATTERN,
  SUPPORTED_LANGUAGES,
  SUPPORTED_NUMBER_LOCALES,
  SYSTEM_SETTING_KEYS,
  isInstitutionalDomain,
  normalizeDomainString,
  parseInstitutionalDomains,
  toSystemSettings,
} from './system-settings.models';
export type {
  ReportLimits,
  SystemLanguage,
  SystemNumberLocale,
  SystemSetting,
  SystemSettingKey,
  SystemSettingValueMap,
  SystemSettings,
  TypedSystemSetting,
} from './system-settings.models';
export { SYSTEM_SETTINGS_ENDPOINT, SystemSettingsService } from './system-settings.service';
