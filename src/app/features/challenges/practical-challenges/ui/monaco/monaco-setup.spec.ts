import monaco from './monaco-setup';

describe('Monaco setup', () => {
  it('registers Java as a supported editor language', () => {
    expect(monaco.languages.getLanguages().some(language => language.id === 'java')).toBe(true);
  });
});
