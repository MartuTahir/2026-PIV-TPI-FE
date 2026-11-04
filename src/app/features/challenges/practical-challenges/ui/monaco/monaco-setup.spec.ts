import monaco, { ensureMonacoStylesheet, MONACO_STYLESHEET_HREF } from './monaco-setup';

describe('Monaco setup', () => {
  it('registers Java as a supported editor language', () => {
    expect(monaco.languages.getLanguages().some(language => language.id === 'java')).toBe(true);
  });
  it('registers JavaScript for source and test highlighting', () => {
    expect(monaco.languages.getLanguages().some(language => language.id === 'javascript')).toBe(
      true,
    );
  });
  it('registers C#, so the language registry monacoId colors C# sources and tests', () => {
    expect(monaco.languages.getLanguages().some(language => language.id === 'csharp')).toBe(true);
  });
  it('registers HTML and CSS, so a pasted page is colored as code and not as plain text', () => {
    const ids = monaco.languages.getLanguages().map(language => language.id);
    expect(ids).toContain('html');
    expect(ids).toContain('css');
  });

  it('registers frontend authoring languages', () => {
    const ids = monaco.languages.getLanguages().map(language => language.id);
    expect(ids).toContain('typescript');
    expect(ids).toContain('scss');
    expect(ids).toContain('markdown');
    expect(ids).toContain('yaml');
    expect(ids).toContain('xml');
  });

  describe('stylesheet (built apart, so only pages with an editor download it)', () => {
    it('adds the stylesheet when the editor module loads', () => {
      const links = document.head.querySelectorAll('link[data-monaco-stylesheet]');
      expect(links.length).toBe(1);
      expect(links[0].getAttribute('href')).toBe(MONACO_STYLESHEET_HREF);
    });

    it('adds it only once', () => {
      ensureMonacoStylesheet();
      ensureMonacoStylesheet();
      expect(document.head.querySelectorAll('link[data-monaco-stylesheet]').length).toBe(1);
    });
  });
});
