import { describe, expect, it } from 'vitest';

import { displayUrl, hostOf, parentDomainOf } from './llm-provider-presets';

describe('llm-provider-presets', () => {
  describe('hostOf', () => {
    it.each([
      ['https://api.groq.com/openai/v1', 'api.groq.com'],
      ['http://localhost:11434/v1', 'localhost:11434'],
      ['https://user:secret@llm.example.com/v1?key=abc', 'llm.example.com'],
    ])('readsTheHostOf_%s', (url, host) => {
      expect(hostOf(url)).toBe(host);
    });

    it.each([
      ['llm.example.com/v1?key=abc', 'llm.example.com'],
      ['user:secret@llm.example.com/v1', 'llm.example.com'],
      ['localhost:11434', 'localhost:11434'],
    ])('keepsOnlyTheHostOfATextThatIsNotAUrl_%s', (url, host) => {
      expect(hostOf(url)).toBe(host);
    });
  });

  describe('parentDomainOf', () => {
    it.each([
      [
        'https://tpi-llm-toxicity.orangepebble-8aa71ef1.chilecentral.azurecontainerapps.io',
        'azurecontainerapps.io',
      ],
      ['https://svc.example.com:8443/v1', 'example.com'],
      ['http://localhost:11434', 'localhost'],
    ])('keepsTheLastTwoLabelsOf_%s', (url, domain) => {
      expect(parentDomainOf(url)).toBe(domain);
    });
  });

  describe('parentDomainOf with an IP address', () => {
    it.each([
      ['https://10.0.0.5', '10.0.0.5'],
      ['https://10.0.0.5:8443/v1', '10.0.0.5'],
      ['https://[::1]:8443', '[::1]'],
    ])('keepsTheWholeAddressOf_%s', (url, address) => {
      expect(parentDomainOf(url)).toBe(address);
    });
  });

  describe('displayUrl', () => {
    it.each([
      ['https://api.groq.com/openai/v1', 'https://api.groq.com/openai/v1'],
      ['https://api.example.com/', 'https://api.example.com'],
      ['https://user:secret@llm.example.com/v1?key=abc#frag', 'https://llm.example.com/v1'],
    ])('dropsCredentialsQueryAndFragment_%s', (url, shown) => {
      expect(displayUrl(url)).toBe(shown);
    });

    it.each([
      ['llm.example.com/v1?key=abc', 'llm.example.com/v1'],
      ['user:secret@llm.example.com/v1#x', 'llm.example.com/v1'],
    ])('cleansATextThatIsNotAUrl_%s', (url, shown) => {
      expect(displayUrl(url)).toBe(shown);
    });
  });
});
