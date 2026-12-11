import { describe, expect, test } from '@rstest/core';

import { compileIgnoreFiles } from './ignore';

describe('compileIgnoreFiles', () => {
  test('reads every line of a file as a rule', () => {
    const isIgnored = compileIgnoreFiles(['# build output\n*.log\r\n/dist\n\nnode_modules/\n']);

    expect(isIgnored('notes/debug.log')).toBe(true);
    expect(isIgnored('dist/main.js')).toBe(true);
    expect(isIgnored('notes/dist/main.js')).toBe(false);
    expect(isIgnored('app/node_modules/x/index.js')).toBe(true);
    expect(isIgnored('notes/a.md')).toBe(false);
  });

  test('lets a later file take back what an earlier one ignores', () => {
    const isIgnored = compileIgnoreFiles(['*.log\ndrafts', '!keep.log']);

    expect(isIgnored('keep.log')).toBe(false);
    expect(isIgnored('other.log')).toBe(true);
    expect(isIgnored('drafts/a.md')).toBe(true);
  });

  test('ignores nothing without a file', () => {
    expect(compileIgnoreFiles([])('a.md')).toBe(false);
  });
});
