import { describe, expect, test } from '@rstest/core';

import { findMatches } from './matcher';
import { compileQuery } from './query';
import { buildReplacement, planReplacement, shiftOffset } from './replace';

const replace = (
  content: string,
  pattern: string,
  replacement: string,
  { isRegex = false, preserveCase = false } = {},
) => {
  const compiled = compileQuery({ pattern, isRegex, matchCase: false, wholeWord: false });
  if (!compiled.ok) {
    throw new Error(compiled.reason);
  }
  return findMatches(content, compiled.query).map((match) =>
    buildReplacement(match, { replacement, isRegex, preserveCase }),
  );
};

describe('buildReplacement', () => {
  test('inserts a literal replacement verbatim', () => {
    expect(replace('price', 'price', '$1 $& \\n')).toEqual(['$1 $& \\n']);
  });

  test('expands capture groups of a regular expression', () => {
    expect(
      replace('2024-01-15', '(\\d{4})-(\\d{2})-(\\d{2})', '$2/$3/$1', { isRegex: true }),
    ).toEqual(['01/15/2024']);
    expect(replace('[[note]]', '\\[\\[(?<name>.+?)\\]\\]', '<$<name>>', { isRegex: true })).toEqual(
      ['<note>'],
    );
  });

  test('expands the whole match, a dollar sign and escapes', () => {
    expect(replace('abc', 'b', '[$&|$0|$$]\\t\\n\\\\', { isRegex: true })).toEqual([
      '[b|b|$]\t\n\\',
    ]);
  });

  test('keeps references to missing groups as they are', () => {
    expect(replace('abc', '(b)', '$1$2$10', { isRegex: true })).toEqual(['b$2b0']);
    expect(replace('abc', 'b', '$1 $<name> $', { isRegex: true })).toEqual(['$1 $<name> $']);
  });

  test('uses an empty string for a group that did not take part', () => {
    expect(replace('b', '(a)?b', '[$1]', { isRegex: true })).toEqual(['[]']);
  });

  test('uses an empty string for a name that no group of the expression has', () => {
    expect(
      replace('foo', '(?<word>foo)', '[$<word>|$<other>|$<constructor>]', { isRegex: true }),
    ).toEqual(['[foo||]']);
  });

  test('preserves the capitalization of each match', () => {
    expect(replace('user User USER', 'user', 'account', { preserveCase: true })).toEqual([
      'account',
      'Account',
      'ACCOUNT',
    ]);
  });

  test('preserves the case of a first letter that takes two code units', () => {
    expect(replace('𐐀oo', '𐐀oo', 'bar', { preserveCase: true })).toEqual(['Bar']);
  });

  test('preserves case word by word across hyphens or underscores', () => {
    expect(
      replace('Foo-Bar FOO_BAR', 'foo[-_]bar', 'new-name', { isRegex: true, preserveCase: true }),
    ).toEqual(['New-Name', 'NEW-NAME']);
  });

  test('leaves the replacement alone when the match has no letter case', () => {
    expect(replace('検索', '検索', 'Search', { preserveCase: true })).toEqual(['Search']);
  });
});

describe('planReplacement', () => {
  const compile = (pattern: string, isRegex = false) => {
    const compiled = compileQuery({ pattern, isRegex, matchCase: false, wholeWord: false });
    if (!compiled.ok) {
      throw new Error(compiled.reason);
    }
    return compiled.query;
  };
  const options = { replacement: 'new', isRegex: false, preserveCase: false };

  test('replaces only the chosen matches', () => {
    const query = compile('old');
    const content = 'old one\nold two\nold three';
    const [first, , third] = findMatches(content, query);

    expect(planReplacement(content, query, [first!, third!], options)).toEqual({
      content: 'new one\nold two\nnew three',
      edits: [
        { start: 0, end: 3, text: 'new' },
        { start: 16, end: 19, text: 'new' },
      ],
    });
  });

  test('follows a match that moved without changing its line and column', () => {
    const query = compile('old');
    const [match] = findMatches('a\nold', query);

    expect(planReplacement('abcdef\nold', query, [match!], options)?.content).toBe('abcdef\nnew');
  });

  test('refuses when the file changed under a match', () => {
    const query = compile('old');
    const [match] = findMatches('keep old', query);

    expect(planReplacement('keep ald', query, [match!], options)).toBeNull();
    expect(planReplacement('a line above\nkeep old', query, [match!], options)).toBeNull();
    expect(planReplacement('keep OLD', compile('old'), [match!], options)).toBeNull();
  });

  test('refuses when another occurrence took the place of the chosen one', () => {
    const query = compile('old');
    const [, second] = findMatches('old A\nold B', query);

    expect(planReplacement('old X\nold A\nold B', query, [second!], options)).toBeNull();
  });

  test('refuses when a capture from another line is no longer the one found', () => {
    const query = compile('a(?=\\n(.))', true);
    const [match] = findMatches('a\nb', query);

    expect(
      planReplacement('a\nc', query, [match!], {
        replacement: '$1',
        isRegex: true,
        preserveCase: false,
      }),
    ).toBeNull();
  });

  test('accepts a match across lines whose line endings changed', () => {
    const query = compile('one\ntwo');
    const [match] = findMatches('one\r\ntwo', query);

    expect(planReplacement('one\ntwo', query, [match!], options)?.content).toBe('new');
  });

  test('tells where the text after its edits ends up', () => {
    const query = compile('old');
    const content = 'old one old two';
    const { edits } = planReplacement(content, query, findMatches(content, query), {
      ...options,
      replacement: 'longer',
    })!;

    expect([3, 8, 11].map((offset) => shiftOffset(edits, offset))).toEqual([6, 11, 17]);
  });

  test('expands capture groups from the current content', () => {
    const query = compile('(\\w+)@(\\w+)', true);
    const content = 'mail bob@example now';

    expect(
      planReplacement(content, query, findMatches(content, query), {
        replacement: '$2:$1',
        isRegex: true,
        preserveCase: false,
      })?.content,
    ).toBe('mail example:bob now');
  });
});
