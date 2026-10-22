/** A folder of the tree. A chain of single-child folders is one row, e.g. `src/main/java`. */
export interface TreeFolderRow {
  readonly kind: 'folder';
  readonly depth: number;
  readonly name: string;
}

/** A file of the tree. `status` is `null` when the view does not report one. */
export interface TreeFileRow<Status extends string = string> {
  readonly kind: 'file';
  readonly depth: number;
  readonly name: string;
  readonly path: string;
  readonly status: Status | null;
}

export type TreeRow<Status extends string = string> = TreeFolderRow | TreeFileRow<Status>;

/** What the tree needs from a file: its path and, optionally, its change status. */
export interface TreeSource<Status extends string = string> {
  readonly path: string;
  readonly status?: Status | null;
}

interface FolderNode<Status extends string> {
  readonly name: string;
  readonly folders: Map<string, FolderNode<Status>>;
  readonly files: TreeFileRow<Status>[];
}

/**
 * Flattens the paths of the files into the rows of a file tree, depth first, the way GitHub
 * shows it: folders come from the path segments, and a folder that holds only one folder and no
 * file is merged with it into a single row.
 * @param files files to place in the tree, in display order
 * @returns the rows in display order
 */
export function fileTree<Status extends string>(
  files: readonly TreeSource<Status>[],
): TreeRow<Status>[] {
  const root: FolderNode<Status> = { name: '', folders: new Map(), files: [] };
  const sorted = [...files].sort((left, right) => left.path.localeCompare(right.path));

  for (const file of sorted) {
    const segments = file.path.split('/');
    let node = root;
    for (const name of segments.slice(0, -1)) {
      let child = node.folders.get(name);
      if (!child) {
        child = { name, folders: new Map(), files: [] };
        node.folders.set(name, child);
      }
      node = child;
    }
    node.files.push({
      kind: 'file',
      depth: 0,
      name: segments[segments.length - 1] ?? file.path,
      path: file.path,
      status: file.status ?? null,
    });
  }

  const rows: TreeRow<Status>[] = [];
  const visit = (node: FolderNode<Status>, depth: number): void => {
    for (const folder of node.folders.values()) {
      let name = folder.name;
      let current = folder;
      while (current.files.length === 0 && current.folders.size === 1) {
        const [only] = current.folders.values();
        if (!only) break;
        name = `${name}/${only.name}`;
        current = only;
      }
      rows.push({ kind: 'folder', depth, name });
      visit(current, depth + 1);
    }
    for (const file of node.files) rows.push({ ...file, depth });
  };
  visit(root, 0);
  return rows;
}
