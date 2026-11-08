import { sharedRun, similarityTokens } from './evidence-similarity-structure';

describe('similarityTokens', () => {
  it('collapses names, texts and numbers and drops comments', () => {
    expect(similarityTokens('if (x) { return 1; } // note', 'a.js').join(' ')).toBe(
      'if ( id ) { return num ; }',
    );
  });

  it('uses the comment style of the file extension', () => {
    expect(similarityTokens('x = 1 # note', 'a.py').join(' ')).toBe('id = num');
    expect(similarityTokens('select 1 -- note', 'a.sql').join(' ')).toBe('select num');
  });
});

describe('sharedRun', () => {
  it('finds the run two lists of CSS variables share, not the whole snippet', () => {
    const left = similarityTokens('--bg1:#17001f; --bg2:#06000d;', 'a.html');
    const right = similarityTokens('--ink: #eef2ff; --muted: #8b93ad;', 'b.html');
    expect(sharedRun(left, right)).toBe('; - - id : # num ;');
    expect(
      sharedRun(
        similarityTokens('--bg1:#17001f;', 'a.css'),
        similarityTokens('--ink: #eef2ff;', 'b.css'),
      ),
    ).toBe('- - id : #');
  });

  it('is empty when nothing is shared and cut when the run is long', () => {
    expect(sharedRun(['a'], ['b'])).toBe('');
    const long = Array.from({ length: 40 }, () => ';');
    expect(sharedRun(long, long).endsWith('…')).toBe(true);
  });
});
