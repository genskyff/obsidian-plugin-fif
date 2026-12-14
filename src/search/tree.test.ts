import { describe, expect, test } from '@rstest/core';

import type { FileMatches } from './engine';
import { findMatches } from './matcher';
import { compileQuery } from './query';
import { buildRows, folderPaths, isUnder, type Row } from './tree';

const compiled = compileQuery({ pattern: 'x', isRegex: false, matchCase: false, wholeWord: false });
if (!compiled.ok) {
  throw new Error(compiled.reason);
}
const { query } = compiled;

const file = (path: string, count = 1): FileMatches => ({
  path,
  matches: findMatches('x'.repeat(count), query),
});

/** A row as a line of text: its indentation, what it shows, and how many matches it counts */
const describeRow = (row: Row) => {
  const indent = '  '.repeat(row.depth);
  if (row.kind === 'match') {
    return `${indent}#${row.index}`;
  }
  const mark = row.collapsed ? '+' : '-';
  return row.kind === 'folder'
    ? `${indent}${mark} ${row.label}/ ${row.count}`
    : `${indent}${mark} ${row.file.path} ${row.file.matches.length}`;
};

const rows = (files: FileMatches[], collapsed: string[], asTree: boolean) =>
  buildRows(files, new Set(collapsed), asTree).map(describeRow);

describe('buildRows', () => {
  const files = [file('tasks/a/SPEC.md', 2), file('tasks/b.md'), file('top.md')];

  test('lists file by file, each with its matches', () => {
    expect(rows(files, ['tasks/b.md'], false)).toEqual([
      '- tasks/a/SPEC.md 2',
      '  #0',
      '  #1',
      '+ tasks/b.md 1',
      '- top.md 1',
      '  #0',
    ]);
  });

  test('nests the files under their folders in a tree', () => {
    expect(rows(files, [], true)).toEqual([
      '- tasks/ 3',
      '  - a/ 2',
      '    - tasks/a/SPEC.md 2',
      '      #0',
      '      #1',
      '  - tasks/b.md 1',
      '    #0',
      '- top.md 1',
      '  #0',
    ]);
  });

  test('gives one row to a folder that only holds another folder', () => {
    expect(rows([file('a/b/c/x.md'), file('a/b/c/d/y.md'), file('e/f/z.md')], [], true)).toEqual([
      '- a/b/c/ 2',
      '  - d/ 1',
      '    - a/b/c/d/y.md 1',
      '      #0',
      '  - a/b/c/x.md 1',
      '    #0',
      '- e/f/ 1',
      '  - e/f/z.md 1',
      '    #0',
    ]);
  });

  test('hides what is inside a collapsed folder', () => {
    expect(rows(files, ['tasks/a/', 'top.md'], true)).toEqual([
      '- tasks/ 3',
      '  + a/ 2',
      '  - tasks/b.md 1',
      '    #0',
      '+ top.md 1',
    ]);
  });

  test('gives a folder one row even when its files are not next to each other', () => {
    expect(
      rows([file('a/1.md'), file('b/1.md'), file('a/2.md')], ['a/1.md', 'a/2.md'], true),
    ).toEqual(['- a/ 2', '  + a/1.md 1', '  + a/2.md 1', '- b/ 1', '  - b/1.md 1', '    #0']);
  });
});

describe('folder paths', () => {
  test('lists the folders around a file from the outermost one', () => {
    expect(folderPaths('a/b/c.md')).toEqual(['a/', 'a/b/']);
    expect(folderPaths('c.md')).toEqual([]);
  });

  test('tells a folder from a file or folder whose name starts the same', () => {
    expect(isUnder('notes/a.md', 'notes/')).toBe(true);
    expect(isUnder('notes-old/a.md', 'notes/')).toBe(false);
    expect(isUnder('notes/a.md', 'notes/a.md')).toBe(true);
    expect(isUnder('notes/a.md.bak', 'notes/a.md')).toBe(false);
  });
});
