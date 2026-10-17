import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/** Catalog migration of SYS-01..05, whose descriptions the definitions rest on. */
const CATALOG =
  'tpi-backoffice@5484a130:src/main/resources/db/migration/V36__system_parameters_catalog.sql';

/** Rules the backend applies to SYS-05 (min ≤ default ≤ max, each from 1 to 366 days). */
const RULES =
  'tpi-backoffice@5484a130:src/main/java/ar/edu/utn/frc/tup/p4/administration/services/impl/SystemSettingRules.java';

/** Endpoint of the settings: anyone signed in reads them, only an ADMIN changes them. */
const CONTROLLER =
  'tpi-backoffice@5484a130:src/main/java/ar/edu/utn/frc/tup/p4/administration/controllers/SystemSettingController.java';

/** Where each person's language choice is kept: their browser, not a profile. */
const LANG_PREFERENCE = '2026-PIV-TPI-FE@00103851:src/app/core/i18n/lang-preference.ts';

/** Where the format options are built, each one labelled with how it looks. */
const FORMAT_OPTIONS =
  '2026-PIV-TPI-FE:src/app/features/admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.ts (dateTimeFormatOptions, numberLocaleOptions)';

/** The definitions were written and approved by the owner of the screen. */
const OWNER = 'defined by Valentina Maldonado (Group 06, Backoffice), 2026-10-17';

/**
 * Help of the system settings screen: one for the screen and one per group, beside each
 * heading. The texts live in the `admin.settings.help.*` dictionaries. Only what the platform
 * does today is said: what the report screens (S3-22, S3-24) and `core/format` (S3-12) will do
 * is added when they ship.
 */
export const SYSTEM_SETTINGS_HELP_TOPICS: Readonly<
  Record<'overview' | 'region' | 'formats' | 'reportPeriod', HelpTopic>
> = {
  overview: {
    id: 'overview',
    titleKey: 'admin.settings.help.overview.title',
    stepKeys: ['admin.settings.help.overview.step1', 'admin.settings.help.overview.step2'],
    sources: [`${CATALOG} (L2-4)`, `${CONTROLLER} (L106-107)`, OWNER],
  },
  region: {
    id: 'region',
    titleKey: 'admin.settings.help.region.title',
    stepKeys: ['admin.settings.help.region.step1', 'admin.settings.help.region.step2'],
    sources: [`${CATALOG} (L33-34)`, `${LANG_PREFERENCE} (L6-18)`, OWNER],
  },
  formats: {
    id: 'formats',
    titleKey: 'admin.settings.help.formats.title',
    stepKeys: ['admin.settings.help.formats.step1', 'admin.settings.help.formats.step2'],
    sources: [`${CATALOG} (L35-36)`, FORMAT_OPTIONS, OWNER],
  },
  reportPeriod: {
    id: 'reportPeriod',
    titleKey: 'admin.settings.help.reportPeriod.title',
    stepKeys: ['admin.settings.help.reportPeriod.step1', 'admin.settings.help.reportPeriod.step2'],
    sources: [`${CATALOG} (L37)`, `${RULES} (L164, L186)`, OWNER],
  },
};
