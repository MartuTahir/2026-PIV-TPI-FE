import es from '../../../../../../assets/i18n/es.json';
import en from '../../../../../../assets/i18n/en.json';

import { AI_DOMAINS } from './ai-consumption.models';
import { domainLabel, domainLabelKey } from './ai-domain-labels';

/** Reads a dotted key from a nested dictionary. */
function lookup(dictionary: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[part]
          : undefined,
      dictionary,
    );
}

describe('domainLabelKey', () => {
  it('turns the snake_case domain into the camelCase key of the dictionaries', () => {
    expect(domainLabelKey('personalized_challenge')).toBe(
      'admin.aiConsumption.domains.personalizedChallenge',
    );
    expect(domainLabelKey('open_answer_grader')).toBe(
      'admin.aiConsumption.domains.openAnswerGrader',
    );
  });

  it('has a name for every domain in both languages', () => {
    for (const domain of AI_DOMAINS) {
      expect(typeof lookup(es, domainLabelKey(domain))).toBe('string');
      expect(typeof lookup(en, domainLabelKey(domain))).toBe('string');
    }
  });
});

describe('domainLabel', () => {
  const i18n = { t: (key: string): string => `<${key}>` };

  it('translates a domain the closed list knows', () => {
    expect(domainLabel('tutor', i18n)).toBe('<admin.aiConsumption.domains.tutor>');
  });

  it('reads none reported as unattributed', () => {
    expect(domainLabel('', i18n)).toBe('<admin.aiConsumption.domains.unattributed>');
  });

  it('labels unknown domains without exposing internal or prototype keys', () => {
    expect(domainLabel('brand_new', i18n)).toBe('<admin.aiConsumption.domains.unknown>');
    expect(domainLabel('constructor', i18n)).toBe('<admin.aiConsumption.domains.unknown>');
  });
});
