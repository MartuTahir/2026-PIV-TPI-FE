import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { LLM_PROVIDERS_HELP_TOPICS } from './help-topics';

export const LLM_PROVIDERS_HELP_SOURCES: Readonly<
  Record<keyof typeof LLM_PROVIDERS_HELP_TOPICS, HelpSources>
> = {
  global: ['defined in admin.llm.providers.lede'],
  course: ['defined in admin.llm.providers.courseLede'],
  mine: ['defined in admin.llm.providers.mineLede'],
  vault: ['defined in admin.llm.providers.vault.upBody'],
};
