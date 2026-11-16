import { describe, expect, it } from 'vitest';

import { checkNotebookFile, isNotebookUrl } from './notebook-upload';

const limits = { maxFileBytes: 20 * 1024 * 1024, maxOwnSources: 10 };
const file = (name: string, size: number): { name: string; size: number } => ({ name, size });

describe('checkNotebookFile', () => {
  it('accepts a file within the limits, whatever the case of its extension', () => {
    expect(checkNotebookFile(file('Apunte.PDF', 1000), limits, 0)).toBeNull();
    expect(checkNotebookFile(file('notas.md', 1000), limits, 9)).toBeNull();
  });

  it('refuses when the notebook is full, before looking at the file', () => {
    expect(checkNotebookFile(file('a.pdf', 1000), limits, 10)).toBe('limitReached');
  });

  it('refuses empty and oversized files', () => {
    expect(checkNotebookFile(file('a.pdf', 0), limits, 0)).toBe('empty');
    expect(checkNotebookFile(file('a.pdf', limits.maxFileBytes + 1), limits, 0)).toBe('tooLarge');
    expect(checkNotebookFile(file('a.pdf', limits.maxFileBytes), limits, 0)).toBeNull();
  });

  it('refuses types it cannot read, and names without extension', () => {
    expect(checkNotebookFile(file('video.mp4', 1000), limits, 0)).toBe('notAccepted');
    expect(checkNotebookFile(file('README', 1000), limits, 0)).toBe('notAccepted');
  });
});

describe('isNotebookUrl', () => {
  it('takes http and https addresses only', () => {
    expect(isNotebookUrl(' https://youtu.be/abc ')).toBe(true);
    expect(isNotebookUrl('http://example.com/a')).toBe(true);
    expect(isNotebookUrl('ftp://example.com')).toBe(false);
    expect(isNotebookUrl('javascript:alert(1)')).toBe(false);
    expect(isNotebookUrl('not a url')).toBe(false);
  });
});
