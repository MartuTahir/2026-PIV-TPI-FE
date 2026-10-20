import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { AI_CONSUMPTION_HELP_TOPICS } from './help-topics';

/** Documented origin of estimated amounts note in AI consumption */
const ESTIMATED_DOC =
  '2026-PIV-TPI-FE:src/app/features/admin/slices/17-ai-consumption/ui/estimated-amounts-note/estimated-amounts-note.component.ts (L8-9)';

/** The definition was approved by the owner of the screen */
const OWNER = 'defined by Regina (Group 06, Backoffice), 2026-10-20';

/**
 * Evidence behind the text of each help topic. Read only by specs.
 */
export const AI_CONSUMPTION_HELP_SOURCES: Readonly<
  Record<keyof typeof AI_CONSUMPTION_HELP_TOPICS, HelpSources>
> = {
  estimated: [ESTIMATED_DOC, OWNER],
};
