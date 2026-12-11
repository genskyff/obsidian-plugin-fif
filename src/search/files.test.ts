import { describe, expect, test } from '@rstest/core';

import { comparePaths, extensionOf } from './files';

const sorted = (...paths: string[]) => paths.sort(comparePaths);

describe('comparePaths', () => {
  test('lists the folders of a folder before its files', () => {
    expect(sorted('b.md', 'a/z.md', 'a/b/c.md', 'a.md', 'c/a.md')).toEqual([
      'a/b/c.md',
      'a/z.md',
      'c/a.md',
      'a.md',
      'b.md',
    ]);
  });

  test('orders names by their numbers, ignoring case', () => {
    expect(sorted('10.md', 'b.md', '9.md', 'A.md')).toEqual(['9.md', '10.md', 'A.md', 'b.md']);
  });

  test('keeps the files of a folder together when another one differs only by case', () => {
    expect(sorted('a/2.md', 'A/1.md', 'a/1.md', 'A/2.md')).toEqual([
      'A/1.md',
      'A/2.md',
      'a/1.md',
      'a/2.md',
    ]);
  });
});

describe('extensionOf', () => {
  test('takes a name that only starts with a dot for one without an extension', () => {
    expect(extensionOf('notes/.hidden.md')).toBe('md');
    expect(extensionOf('.gitignore')).toBe('');
    expect(extensionOf('notes.old/readme')).toBe('');
  });
});
