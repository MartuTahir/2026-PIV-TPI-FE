import { describe, expect, it } from 'vitest';

import {
  checkNotebookFile,
  fileLimitReached,
  isNotebookUrl,
  notebookAccept,
} from './notebook-upload';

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

describe('checkNotebookFile with the types the backend accepts', () => {
  const only = (acceptedTypes: string[]): typeof limits & { acceptedTypes: string[] } => ({
    ...limits,
    acceptedTypes,
  });

  it('follows the backend list, as extensions or media types', () => {
    expect(checkNotebookFile(file('a.pdf', 1), only(['pdf']), 0)).toBeNull();
    expect(checkNotebookFile(file('a.docx', 1), only(['.PDF']), 0)).toBe('notAccepted');
    expect(
      checkNotebookFile({ name: 'scan', size: 1, type: 'image/png' }, only(['image/png']), 0),
    ).toBeNull();
    expect(checkNotebookFile(file('a.png', 1), only(['image/png']), 0)).toBe('notAccepted');
  });

  it('keeps the fixed list while the backend sends none', () => {
    expect(checkNotebookFile(file('a.docx', 1), only([]), 0)).toBeNull();
  });
});

describe('notebookAccept', () => {
  it('builds the picker list from the backend types, or the fixed one', () => {
    expect(notebookAccept(['pdf', '.md', 'image/png'])).toBe('.pdf,.md,image/png');
    expect(notebookAccept([])).toContain('.pdf');
    expect(notebookAccept()).toContain('.webp');
  });
});

describe('checkNotebookFile with the course file limit', () => {
  const pdf = { name: 'tp.pdf', size: 1024, type: 'application/pdf' };
  const courseLimits = { maxFileBytes: 2048, maxOwnSources: 10, maxFiles: 3 };

  it('refuses another file once the course limit is reached, notes and links aside', () => {
    expect(checkNotebookFile(pdf, courseLimits, 5, 2)).toBeNull();
    expect(checkNotebookFile(pdf, courseLimits, 5, 3)).toBe('fileLimitReached');
    expect(fileLimitReached(courseLimits, 3)).toBe(true);
  });

  it('never limits files when the backend does not send the course limit', () => {
    expect(checkNotebookFile(pdf, { maxFileBytes: 2048, maxOwnSources: 10 }, 5, 50)).toBeNull();
    expect(fileLimitReached({}, 50)).toBe(false);
  });
});
