import { describe, expect, it } from 'vitest';

import { highlightRows, CodeTokenizer } from './code-syntax';

describe('highlightRows with a grammar that loads in the background', () => {
  it('waits for typed tokens instead of keeping the first file plain', async () => {
    let calls = 0;
    const grammarLoadingTokenizer: CodeTokenizer = (text: string) => {
      calls += 1;
      return text
        .split('\n')
        .map(() =>
          calls <= 2 ? [{ offset: 0, type: '' }] : [{ offset: 0, type: 'keyword.java' }],
        );
    };

    const spans = await highlightRows(
      {
        path: 'Main.java',
        languageId: 'java',
        rows: [{ kind: 'context', oldLine: 1, newLine: 1, text: 'return total' }],
      },
      () => Promise.resolve(grammarLoadingTokenizer),
    );

    expect(spans[0]).toEqual([{ text: 'return total', kind: 'keyword' }]);
    expect(calls).toBeGreaterThan(2);
  });

  it('gives up after a bounded wait and still returns the text', async () => {
    const neverTyped: CodeTokenizer = text => text.split('\n').map(() => [{ offset: 0, type: '' }]);

    const spans = await highlightRows(
      {
        path: 'Main.java',
        languageId: 'java',
        rows: [{ kind: 'add', oldLine: null, newLine: 1, text: 'class A {}' }],
      },
      () => Promise.resolve(neverTyped),
    );

    expect(spans[0].map(span => span.text).join('')).toBe('class A {}');
  });
});
