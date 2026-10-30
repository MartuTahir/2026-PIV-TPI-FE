import { describe, expect, it } from 'vitest';

import { fileTree } from './file-tree';

describe('fileTree', () => {
  it('merges single-child folder chains and lists the files of the last folder', () => {
    const rows = fileTree([
      { path: 'src/main/java/ar/Calculator.java', status: 'MODIFIED' },
      { path: 'src/main/java/ar/Stats.java', status: 'ADDED' },
      { path: 'README.md', status: null },
    ]);

    expect(rows).toEqual([
      { kind: 'folder', depth: 0, name: 'src/main/java/ar' },
      {
        kind: 'file',
        depth: 1,
        name: 'Calculator.java',
        path: 'src/main/java/ar/Calculator.java',
        status: 'MODIFIED',
      },
      {
        kind: 'file',
        depth: 1,
        name: 'Stats.java',
        path: 'src/main/java/ar/Stats.java',
        status: 'ADDED',
      },
      { kind: 'file', depth: 0, name: 'README.md', path: 'README.md', status: null },
    ]);
  });

  it('keeps a folder with two children as a branch', () => {
    const rows = fileTree([{ path: 'src/a/One.java' }, { path: 'src/b/Two.java' }]);

    expect(rows.map(row => (row.kind === 'folder' ? `[${row.name}]` : row.name))).toEqual([
      '[src]',
      '[a]',
      'One.java',
      '[b]',
      'Two.java',
    ]);
  });

  it('returns no rows without files', () => {
    expect(fileTree([])).toEqual([]);
  });

  it('keeps files of different folders apart when they share a name', () => {
    const rows = fileTree([{ path: 'a/Main.java' }, { path: 'b/Main.java' }]);

    expect(rows.filter(row => row.kind === 'folder').map(row => row.name)).toEqual(['a', 'b']);
    expect(rows.filter(row => row.kind === 'file').map(row => row.path)).toEqual([
      'a/Main.java',
      'b/Main.java',
    ]);
  });

  it('groups frontend submission files under their frontend folder', () => {
    const rows = fileTree([
      { path: 'frontend/package.json' },
      { path: 'frontend/src/main.ts' },
      { path: 'frontend/src/styles.scss' },
    ]);

    expect(rows.filter(row => row.kind === 'folder').map(row => row.name)).toEqual([
      'frontend',
      'src',
    ]);
    expect(rows.filter(row => row.kind === 'file').map(row => row.path)).toEqual([
      'frontend/src/main.ts',
      'frontend/src/styles.scss',
      'frontend/package.json',
    ]);
  });
});
