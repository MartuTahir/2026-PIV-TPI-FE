import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/** Help of the catalog figures that the staff economy screen shows; the concept is Mercado's. */
export const MARKET_CATALOG_HELP_TOPICS: Readonly<Record<'catalog' | 'catalogSpent', HelpTopic>> = {
  catalog: {
    id: 'catalog',
    titleKey: 'marketplace.professor.catalogHelp.catalog.title',
    stepKeys: [
      'marketplace.professor.catalogHelp.catalog.step1',
      'marketplace.professor.catalogHelp.catalog.step2',
    ],
  },
  catalogSpent: {
    id: 'catalogSpent',
    titleKey: 'marketplace.professor.catalogHelp.catalogSpent.title',
    stepKeys: [
      'marketplace.professor.catalogHelp.catalogSpent.step1',
      'marketplace.professor.catalogHelp.catalogSpent.step2',
    ],
  },
};
