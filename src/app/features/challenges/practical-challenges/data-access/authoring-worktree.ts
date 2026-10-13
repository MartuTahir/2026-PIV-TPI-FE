import { MonacoTreeElement } from 'ngx-monaco-tree';

import { WorkspaceFileDto } from './practical-challenges.models';

/** Derive real nested directories from repository files, including empty-folder placeholders. */
export function buildAuthoringTree(files: readonly WorkspaceFileDto[]): MonacoTreeElement[] {
  const roots: MonacoTreeElement[] = [];
  for (const file of files) {
    const parts = file.path.split('/');
    let siblings = roots;
    parts.forEach((name, index) => {
      if (name === '.gitkeep') return;
      const folder = index < parts.length - 1;
      let node = siblings.find(item => item.name === name);
      if (!node) {
        node = folder ? { name, content: [] } : { name };
        siblings.push(node);
      }
      if (folder && node.content) siblings = node.content;
    });
  }
  const sort = (nodes: MonacoTreeElement[]): void => {
    nodes.sort((a, b) => Number(!!b.content) - Number(!!a.content) || a.name.localeCompare(b.name));
    nodes.forEach(node => {
      if (node.content) sort(node.content);
    });
  };
  sort(roots);
  return roots;
}
