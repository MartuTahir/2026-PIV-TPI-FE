export {
  DEFAULT_SYSTEM_SETTINGS,
  INSTITUTIONAL_DOMAIN_PATTERN,
  MAX_ORGANIZATION_LOGO_BYTES,
  ORGANIZATION_LOGO_ACCEPT,
  ORGANIZATION_LOGO_TYPES,
  SUPPORTED_LANGUAGES,
  SUPPORTED_NUMBER_LOCALES,
  SYSTEM_SETTING_KEYS,
  isInstitutionalDomain,
  isOrganizationLogo,
  normalizeDomainString,
  parseInstitutionalDomains,
  toSystemSettings,
} from './system-settings.models';
export type {
  OrganizationLogoType,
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
