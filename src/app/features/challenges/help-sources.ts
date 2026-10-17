import type { HelpSources } from '../../core/ui/help-hint/help-hint.models';
import type { CHALLENGES_HELP_TOPICS } from './help-topics';

/** Repository and commit the definitions were checked against. */
const REPO = '2026-PIV-TPI-FE@303955a3:src/app/features/challenges';

/** The definitions were written and approved by the owner of the topic. */
const OWNER = 'defined by Nicolas Castelli (Group 9, Challenges), 2026-10-17';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `CHALLENGES_HELP_TOPICS` and each entry for at least one source: a help without evidence does not
 * compile.
 */
export const CHALLENGES_HELP_SOURCES: Readonly<
  Record<keyof typeof CHALLENGES_HELP_TOPICS, HelpSources>
> = {
  studentAttempts: [
    `${REPO}/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.ts (L211-269, L480-579)`,
    `${REPO}/data-access/student-attempts.models.ts (L6-31, L40-44)`,
    `${REPO}/data-access/student-attempts.service.ts (L26-44)`,
    OWNER,
  ],
};
