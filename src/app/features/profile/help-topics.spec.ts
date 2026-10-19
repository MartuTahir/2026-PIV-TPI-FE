import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import { PROFILE_HELP_SOURCES } from './help-sources';
import { PROFILE_HELP_TOPICS } from './help-topics';

/** Reads a dot-separated key out of a nested dictionary; `undefined` when it is not there. */
function lookup(dictionary: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node !== null && typeof node === 'object'
          ? (node as Record<string, unknown>)[part]
          : undefined,
      dictionary,
    );
}

describe('PROFILE_HELP_TOPICS', () => {
  const topics = Object.values(PROFILE_HELP_TOPICS);

  for (const topic of topics) {
    it(`has the texts of "${topic.id}" in Spanish and English`, () => {
      for (const key of [topic.titleKey, ...topic.stepKeys]) {
        expect(typeof lookup(es, key)).toBe('string');
        expect(typeof lookup(en, key)).toBe('string');
      }
    });

    it(`keeps "${topic.id}" brief and backs it with a source`, () => {
      expect(topic.stepKeys.length).toBeGreaterThanOrEqual(1);
      expect(topic.stepKeys.length).toBeLessThanOrEqual(3);
      const sources = PROFILE_HELP_SOURCES[topic.id as keyof typeof PROFILE_HELP_SOURCES];
      expect(sources.length).toBeGreaterThanOrEqual(1);
    });
  }

  it('has sources for the topics that exist and for no other', () => {
    expect(Object.keys(PROFILE_HELP_SOURCES).sort()).toEqual(
      Object.keys(PROFILE_HELP_TOPICS).sort(),
    );
  });

  it('keeps the security card explanations in their help topics', () => {
    expect(PROFILE_HELP_TOPICS.password.stepKeys).toEqual([
      'profile.help.password.step1',
      'profile.help.password.step2',
      'profile.help.password.step3',
    ]);
    expect(lookup(es, 'profile.help.password.step1')).toBe(
      'Gestioná la contraseña de tu cuenta institucional.',
    );
    expect(lookup(en, 'profile.help.password.step1')).toBe(
      'Manage the password of your institutional account.',
    );

    expect(PROFILE_HELP_TOPICS.google.stepKeys).toEqual([
      'profile.help.google.step1',
      'profile.help.google.step2',
    ]);
    expect(lookup(es, 'profile.help.google.step1')).toBe(
      'Vinculá tu cuenta de Google para entrar sin contraseña.',
    );
    expect(lookup(en, 'profile.help.google.step1')).toBe(
      'Link your Google account to sign in without a password.',
    );

    expect(PROFILE_HELP_TOPICS.secondaryEmail.stepKeys).toEqual([
      'profile.help.secondaryEmail.step1',
      'profile.help.secondaryEmail.step2',
      'profile.help.secondaryEmail.step3',
    ]);
    expect(lookup(es, 'profile.help.secondaryEmail.step1')).toBe(
      'Agregá un correo personal de respaldo.',
    );
    expect(lookup(en, 'profile.help.secondaryEmail.step1')).toBe(
      'Add a personal email as a backup.',
    );
  });
});
