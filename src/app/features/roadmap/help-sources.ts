import type { HelpSources } from '../../core/ui/help-hint/help-hint.models';
import type { ROADMAP_HELP_TOPICS } from './help-topics';

/** Evidence for each definition; only the topic spec reads this file. */
export const ROADMAP_HELP_SOURCES: Readonly<Record<keyof typeof ROADMAP_HELP_TOPICS, HelpSources>> =
  {
    nodeName: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/embeds/section-nodes/roadmap-section-nodes.component.ts (titleOf reads node.name)',
      '2026-PIV-TPI-FE:docs/roadmap/e02-challenge-source.md (E-13)',
      '2026-PIV-TPI-FE:src/app/features/roadmap/embeds/section-nodes/roadmap-section-nodes.component.ts (openChallengeAuthoring title query param)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (entityEditor.scopeBody)',
      'defined by Benjamin Polzoni, 2026-10-27',
    ],
  };
