import { AI_DOMAINS, isAiDomain } from './ai-consumption.models';

describe('ai-consumption.models', () => {
  it('lists the ten domains of the closed list, unattributed included', () => {
    expect(AI_DOMAINS.length).toBe(10);
    expect(AI_DOMAINS).toContain('unattributed');
  });

  it('recognizes every domain of the closed list', () => {
    for (const domain of AI_DOMAINS) {
      expect(isAiDomain(domain)).toBe(true);
    }
  });

  it('rejects a domain outside the list and values that are not text', () => {
    expect(isAiDomain('Tutor')).toBe(false);
    expect(isAiDomain('personalizedChallenge')).toBe(false);
    expect(isAiDomain('')).toBe(false);
    expect(isAiDomain(undefined)).toBe(false);
    expect(isAiDomain(3)).toBe(false);
  });
});
