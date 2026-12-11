import type { FileMatches } from './engine';

/** A row of the result list. The path of a folder ends with a slash, which no path of a file does. */
export type Row =
  | {
      kind: 'folder';
      path: string;
      label: string;
      count: number;
      collapsed: boolean;
      depth: number;
    }
  | { kind: 'file'; file: FileMatches; collapsed: boolean; depth: number }
  | { kind: 'match'; file: FileMatches; index: number; depth: number };

interface Folder {
  path: string;
  count: number;
  folders: Map<string, Folder>;
  files: FileMatches[];
}

export const rowPath = (row: Row) => (row.kind === 'folder' ? row.path : row.file.path);

/** Whether a file is the one that `path` names, or is inside the folder that it names */
export const isUnder = (file: string, path: string) =>
  path.endsWith('/') ? file.startsWith(path) : file === path;

/** The folders around a file, from the outermost one: `a/`, then `a/b/` */
export const folderPaths = (path: string) => {
  const paths: string[] = [];
  for (let slash = path.indexOf('/'); slash !== -1; slash = path.indexOf('/', slash + 1)) {
    paths.push(path.slice(0, slash + 1));
  }
  return paths;
};

/**
 * The rows to show for `files`, which are in the order of `comparePaths`: file by file, or as a
 * tree of their folders. What is in `collapsed`, by its path, hides the rows below it.
 */
export const buildRows = (
  files: FileMatches[],
  collapsed: ReadonlySet<string>,
  asTree: boolean,
) => {
  const rows: Row[] = [];

  const addFile = (file: FileMatches, depth: number) => {
    const isCollapsed = collapsed.has(file.path);
    rows.push({ kind: 'file', file, collapsed: isCollapsed, depth });
    if (!isCollapsed) {
      for (let index = 0; index < file.matches.length; index++) {
        rows.push({ kind: 'match', file, index, depth: depth + 1 });
      }
    }
  };

  if (!asTree) {
    for (const file of files) {
      addFile(file, 0);
    }
    return rows;
  }

  const root: Folder = { path: '', count: 0, folders: new Map(), files: [] };
  for (const file of files) {
    let folder = root;
    for (const path of folderPaths(file.path)) {
      let child = folder.folders.get(path);
      if (!child) {
        child = { path, count: 0, folders: new Map(), files: [] };
        folder.folders.set(path, child);
      }
      child.count += file.matches.length;
      folder = child;
    }
    folder.files.push(file);
  }

  const addFolder = (parent: Folder, depth: number) => {
    for (let folder of parent.folders.values()) {
      // A folder that holds nothing but another folder shares a row with it
      while (folder.files.length === 0 && folder.folders.size === 1) {
        folder = folder.folders.values().next().value!;
      }
      const isCollapsed = collapsed.has(folder.path);
      rows.push({
        kind: 'folder',
        path: folder.path,
        label: folder.path.slice(parent.path.length, -1),
        count: folder.count,
        collapsed: isCollapsed,
        depth,
      });
      if (!isCollapsed) {
        addFolder(folder, depth + 1);
      }
    }
    for (const file of parent.files) {
      addFile(file, depth);
    }
  };
  addFolder(root, 0);

  return rows;
};
