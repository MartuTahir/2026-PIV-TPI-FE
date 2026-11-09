import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import pt from '../../../assets/i18n/pt.json';

/** The console tabs: each one opens with a title and one plain sentence of what it is for. */
const TABS = [
  'inbox',
  'pending',
  'templates',
  'calendar',
  'profile',
  'retention',
  'batches',
  'inactivity',
  'services',
  'maintenance',
  'audit',
];

describe('privacy console panes', () => {
  for (const [name, dictionary] of [
    ['es', es],
    ['en', en],
    ['pt', pt],
  ] as const) {
    it('has a title and a lead for every tab in ' + name, () => {
      const panes = (dictionary.privacy as unknown as Record<string, Record<string, unknown>>)[
        'panes'
      ] as Record<string, { title?: string; lead?: string }>;
      for (const tab of TABS) {
        expect(panes[tab]?.title?.trim(), tab + ' title').toBeTruthy();
        expect(panes[tab]?.lead?.trim(), tab + ' lead').toBeTruthy();
      }
    });
  }
});
