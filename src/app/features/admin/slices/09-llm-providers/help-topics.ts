import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help topics of Administración › LLM › Proveedores, behind the "i" beside the title (one per
 * scope, the platform, a course or the teacher's own keys) and beside the Vault status.
 */
export const LLM_PROVIDERS_HELP_TOPICS = {
  global: {
    id: 'providers-global',
    titleKey: 'admin.llm.providers.title',
    // The global note used to sit under the page title; the page shows only the title now.
    stepKeys: ['admin.llm.providers.lede', 'admin.llm.providers.globalNote'],
  },
  course: {
    id: 'providers-course',
    titleKey: 'admin.llm.providers.courseTitle',
    stepKeys: ['admin.llm.providers.courseLede'],
  },
  mine: {
    id: 'providers-mine',
    titleKey: 'admin.llm.providers.mineTitle',
    stepKeys: ['admin.llm.providers.mineLede'],
  },
  vault: {
    id: 'providers-vault',
    titleKey: 'admin.llm.providers.vault.up',
    stepKeys: ['admin.llm.providers.vault.upBody'],
  },
} as const satisfies Record<string, HelpTopic>;
