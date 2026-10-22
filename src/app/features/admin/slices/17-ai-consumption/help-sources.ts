import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { AI_CONSUMPTION_HELP_TOPICS } from './help-topics';

/** Contract of the consumption answers: every one carries the `estimated` mark. */
const MODELS =
  '2026-PIV-TPI-FE:src/app/features/admin/slices/17-ai-consumption/data-access/ai-consumption.models.ts (L110, L139-141)';

/** Notice the screens showed before the help: costs come from tokens and a price table. */
const ESTIMATED_NOTE =
  '2026-PIV-TPI-FE:src/app/features/admin/slices/17-ai-consumption/ui/estimated-amounts-note/estimated-amounts-note.component.ts (L7-10)';

/** The definition was written and approved by the owner of the screen. */
const OWNER = 'defined by Luciano Paz (Group 06, Backoffice), 2026-10-20';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `AI_CONSUMPTION_HELP_TOPICS` and each entry for at least one source: a help without evidence
 * does not compile.
 */
export const AI_CONSUMPTION_HELP_SOURCES: Readonly<
  Record<keyof typeof AI_CONSUMPTION_HELP_TOPICS, HelpSources>
> = {
  estimatedAmounts: [MODELS, ESTIMATED_NOTE, OWNER],
};
