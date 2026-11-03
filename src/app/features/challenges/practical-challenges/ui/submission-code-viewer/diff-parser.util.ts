export interface DiffLine {
  readonly type: 'context' | 'removed' | 'added' | 'header' | 'hunk';
  readonly content: string;
  readonly lineNumber?: number; // Line number in the resulting file (for '+' and ' ')
  readonly oldLineNumber?: number; // Line number in original file (for '-' and ' ')
}

export interface DiffFile {
  readonly path: string;
  readonly lines: readonly DiffLine[];
}

export function parseUnifiedDiff(diff: string): DiffFile[] {
  const files: DiffFile[] = [];
  const lines = diff.split('\n');
  let currentFile: DiffFile | null = null;
  let oldLine = 0;
  let newLine = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('--- ')) {
      // End previous file if any
      if (currentFile) files.push(currentFile);
      
      const path = line.slice(4).trim();
      currentFile = { path, lines: [] };
      oldLine = 0;
      newLine = 0;
      continue;
    }
    if (line.startsWith('+++ ')) continue;

    if (line.startsWith('@@')) {
      const match = line.match(/@@ -(\d+),?(\d+)? \+(\d+),?(\d+)? @@/);
      if (match) {
        oldLine = parseInt(match[1], 10);
        newLine = parseInt(match[3], 10);
      }
      (currentFile?.lines || []).push({ type: 'hunk', content: line });
      continue;
    }

    if (!currentFile) continue;

    if (line.startsWith('+')) {
      (currentFile.lines as any).push({ type: 'added', content: line.slice(1), lineNumber: newLine++ });
    } else if (line.startsWith('-')) {
      (currentFile.lines as any).push({ type: 'removed', content: line.slice(1), oldLineNumber: oldLine++ });
    } else if (line.startsWith(' ')) {
      (currentFile.lines as any).push({ type: 'context', content: line.slice(1), lineNumber: newLine++, oldLineNumber: oldLine++ });
    } else {
      (currentFile.lines as any).push({ type: 'header', content: line });
    }
  }

  if (currentFile) files.push(currentFile);
  return files;
}
