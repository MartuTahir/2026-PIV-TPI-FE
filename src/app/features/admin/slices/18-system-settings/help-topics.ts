import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of the system settings screen, one per group, plus the help of the focal organization Git
 * screen. The texts live in the `admin.settings.help.*` and `admin.organizationGit.help.*`
 * dictionaries. Only what the platform does today is said: what the report screens (S3-22, S3-24)
 * and `core/format` (S3-12) will do is added when they ship. The evidence behind each text is in
 * `help-sources.ts`, which only the spec reads, so it does not travel in the bundle.
 */
export const SYSTEM_SETTINGS_HELP_TOPICS: Readonly<
  Record<
    | 'overview'
    | 'organization'
    | 'region'
    | 'formats'
    | 'reportPeriod'
    | 'gitLink'
    | 'organizationGit',
    HelpTopic
  >
> = {
  organizationGit: {
    id: 'organizationGit',
    titleKey: 'admin.organizationGit.title',
    stepKeys: [
      'admin.organizationGit.help.step1',
      'admin.organizationGit.help.step2',
      'admin.organizationGit.help.step3',
    ],
  },
  overview: {
    id: 'overview',
    titleKey: 'admin.settings.help.overview.title',
    stepKeys: ['admin.settings.help.overview.step1', 'admin.settings.help.overview.step2'],
  },
  organization: {
    id: 'organization',
    titleKey: 'admin.settings.help.organization.title',
    stepKeys: ['admin.settings.help.organization.step1', 'admin.settings.help.organization.step2'],
  },
  region: {
    id: 'region',
    titleKey: 'admin.settings.help.region.title',
    stepKeys: ['admin.settings.help.region.step1', 'admin.settings.help.region.step2'],
  },
  formats: {
    id: 'formats',
    titleKey: 'admin.settings.help.formats.title',
    stepKeys: ['admin.settings.help.formats.step1', 'admin.settings.help.formats.step2'],
  },
  reportPeriod: {
    id: 'reportPeriod',
    titleKey: 'admin.settings.help.reportPeriod.title',
    stepKeys: ['admin.settings.help.reportPeriod.step1', 'admin.settings.help.reportPeriod.step2'],
  },
  gitLink: {
    id: 'gitLink',
    titleKey: 'admin.settings.help.gitLink.title',
    stepKeys: [
      'admin.settings.help.gitLink.step1',
      'admin.settings.help.gitLink.step2',
      'admin.settings.help.gitLink.step3',
    ],
  },
};
