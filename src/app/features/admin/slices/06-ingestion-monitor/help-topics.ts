import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of the ingestion monitor: the teams overview, the health light of a team and the events
 * of one team. The texts live in the `admin.ingestion.help.*` dictionaries. They explain the
 * screen; the tooltip of each light still says the rule of that one team. The evidence behind
 * each text is in `help-sources.ts`, which only the spec reads, so it does not travel in the
 * bundle.
 */
export const INGESTION_MONITOR_HELP_TOPICS: Readonly<
  Record<'sources' | 'health' | 'events', HelpTopic>
> = {
  sources: {
    id: 'sources',
    titleKey: 'admin.ingestion.help.sources.title',
    stepKeys: [
      'admin.ingestion.help.sources.step1',
      'admin.ingestion.help.sources.step2',
      'admin.ingestion.help.sources.step3',
    ],
  },
  health: {
    id: 'health',
    titleKey: 'admin.ingestion.help.health.title',
    stepKeys: [
      'admin.ingestion.help.health.step1',
      'admin.ingestion.help.health.step2',
      'admin.ingestion.help.health.step3',
    ],
  },
  events: {
    id: 'events',
    titleKey: 'admin.ingestion.help.events.title',
    stepKeys: [
      'admin.ingestion.help.events.step1',
      'admin.ingestion.help.events.step2',
      'admin.ingestion.help.events.step3',
    ],
  },
};
