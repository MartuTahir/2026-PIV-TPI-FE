import es from '../../../../../../assets/i18n/es.json';
import en from '../../../../../../assets/i18n/en.json';

import { AI_DOMAINS, AiDomain } from './ai-consumption.models';
import { domainLabelKey } from './ai-domain-labels';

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

  it('names a domain the closed list does not know as unattributed instead of an undefined key', () => {
    expect(domainLabelKey('brand_new' as AiDomain)).toBe(
      'admin.aiConsumption.domains.unattributed',
    );
  });

  it('has a name for every domain in both languages', () => {
    for (const domain of AI_DOMAINS) {
      expect(typeof lookup(es, domainLabelKey(domain))).toBe('string');
      expect(typeof lookup(en, domainLabelKey(domain))).toBe('string');
    }
  });
});
