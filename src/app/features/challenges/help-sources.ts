import type { HelpSources } from '../../core/ui/help-hint/help-hint.models';
import type { CHALLENGES_HELP_TOPICS } from './help-topics';

/** Repository and commit the definitions were checked against. */
const REPO = '2026-PIV-TPI-FE@5fd27e86:src/app/features/challenges';

/** The definitions were written and approved by the owner of the topic. */
const OWNER = 'defined by Nicolás Castelli (Group 9, Challenges), 2026-10-17';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `CHALLENGES_HELP_TOPICS` and each entry for at least one source: a help without evidence does not
 * compile.
 */
export const CHALLENGES_HELP_SOURCES: Readonly<
  Record<keyof typeof CHALLENGES_HELP_TOPICS, HelpSources>
> = {
  catalog: [OWNER],
  challengeForm: [
    `${REPO}/pages/challenge-create-page/challenge-create-page.component.ts (L159-165, L238-244, L695-740)`,
    OWNER,
  ],
  challengeTitle: [
    '2026-PIV-TPI-FE:src/app/features/challenges/ui/challenge-definition-card/challenge-definition-card.component.ts (L43-45, title shown as card heading)',
    '2026-PIV-TPI-FE:docs/roadmap/e02-challenge-source.md (L20-24, E-13)',
    '2026-PIV-TPI-FE:src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html (titleFromNode hint condition)',
    'defined by Benjamin Polzoni, 2026-10-27',
  ],
  advancedSettings: [
    `${REPO}/pages/challenge-create-page/challenge-create-page.component.html (L198-265, L293-310)`,
    `${REPO}/types/challenge-settings.ts (L45-120)`,
    OWNER,
  ],
  myAttempts: [
    `${REPO}/pages/my-attempts-page/my-attempts-page.component.ts (L133-180)`,
    `${REPO}/data-access/my-attempts.models.ts (L45-66)`,
    `${REPO}/data-access/submission-tracking.models.ts (L30-36, L73-101)`,
    OWNER,
  ],
};
