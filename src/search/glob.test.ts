import { describe, expect, test } from '@rstest/core';

import { compileGlobs, escapeGlob, splitPatterns } from './glob';

const matches = (patterns: string, path: string) => compileGlobs(patterns)!(path);

describe('compileGlobs', () => {
  test('returns null for an empty list', () => {
    expect(compileGlobs('')).toBeNull();
    expect(compileGlobs(' , ')).toBeNull();
  });

  test('matches a file name pattern in any folder', () => {
    expect(matches('*.md', 'SPEC.md')).toBe(true);
    expect(matches('*.md', 'tasks/12119-x/SPEC.md')).toBe(true);
    expect(matches('*.md', 'tasks/data.csv')).toBe(false);
    expect(matches('SPEC.md', 'tasks/12119-x/SPEC.md')).toBe(true);
  });

  test('matches a folder name anywhere, with everything inside it', () => {
    expect(matches('stories', 'tasks/9117-x/stories/01-a.md')).toBe(true);
    expect(matches('tasks', 'tasks/9117-x/SPEC.md')).toBe(true);
    expect(matches('tasks', 'mytasks/a.md')).toBe(false);
    expect(matches('tasks/@completed', 'tasks/@completed/9117-x/SPEC.md')).toBe(true);
    expect(matches('tasks/', 'tasks/a.md')).toBe(true);
  });

  test('anchors a pattern starting with ./ or / to the vault root', () => {
    expect(matches('./tasks', 'tasks/a.md')).toBe(true);
    expect(matches('./tasks', 'archived/tasks/a.md')).toBe(false);
    expect(matches('/tasks', 'archived/tasks/a.md')).toBe(false);
  });

  test('accepts several patterns separated by commas', () => {
    expect(matches('*.rb, *.csv', 'verify/check.rb')).toBe(true);
    expect(matches('*.rb, *.csv', 'verify/data.csv')).toBe(true);
    expect(matches('*.rb, *.csv', 'verify/notes.md')).toBe(false);
  });

  test('combines several lists, even when one of them has an unbalanced brace', () => {
    const matches = compileGlobs('{draft', 'archive')!;
    expect(matches('archive/a.md')).toBe(true);
    expect(matches('{draft')).toBe(true);
    expect(matches('notes/a.md')).toBe(false);
  });

  test('supports **, ?, braces and character classes', () => {
    expect(matches('tasks/**/SPEC.md', 'tasks/SPEC.md')).toBe(true);
    expect(matches('tasks/**/SPEC.md', 'tasks/a/b/SPEC.md')).toBe(true);
    expect(matches('*.{rb,sh}', 'bin/run.sh')).toBe(true);
    expect(matches('*.{rb,sh}', 'bin/run.py')).toBe(false);
    expect(matches('0?-*.md', 'stories/01-a.md')).toBe(true);
    expect(matches('[0-9]*', 'tasks/9117-x/a.md')).toBe(true);
    expect(matches('[!0-9]*.md', '1.md')).toBe(false);
  });

  test('keeps a character class within one name, and takes a comma in it as a character', () => {
    expect(matches('./a[!x]b.md', 'aQb.md')).toBe(true);
    expect(matches('./a[!x]b.md', 'a/b.md')).toBe(false);
    expect(matches('[a,b].md', 'a.md')).toBe(true);
    expect(matches('[a,b].md', ',.md')).toBe(true);
  });

  test('ignores case', () => {
    expect(matches('spec.MD', 'tasks/SPEC.md')).toBe(true);
  });

  test('takes unbalanced brackets and reversed ranges literally', () => {
    expect(matches('a[b', 'x/a[b')).toBe(true);
    expect(matches('a{b', 'x/a{b')).toBe(true);
    expect(matches('[z-a].md', '[z-a].md')).toBe(true);
  });
});

describe('escapeGlob', () => {
  test('makes a path with pattern characters match only itself', () => {
    const folder = 'notes/a, b {draft} [1]*';

    expect(splitPatterns(`./${escapeGlob(folder)}`)).toHaveLength(1);
    expect(matches(`./${escapeGlob(folder)}`, `${folder}/x.md`)).toBe(true);
    expect(matches(`./${escapeGlob(folder)}`, 'notes/a/x.md')).toBe(false);
  });
});
