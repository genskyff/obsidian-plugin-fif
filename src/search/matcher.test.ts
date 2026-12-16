import { describe, expect, test } from '@rstest/core';

import { findMatches, positionAt } from './matcher';
import { compileQuery, type QueryOptions } from './query';

const search = (
  content: string,
  options: Partial<QueryOptions> & { pattern: string },
  limit?: number,
) => {
  const compiled = compileQuery({ isRegex: false, matchCase: false, wholeWord: false, ...options });
  if (!compiled.ok) {
    throw new Error(compiled.reason);
  }
  return findMatches(content, compiled.query, limit);
};

const texts = (...args: Parameters<typeof search>) => search(...args).map((match) => match.text);

describe('literal search', () => {
  test('reports the position of every occurrence', () => {
    const matches = search('foo bar\nbaz foo foo', { pattern: 'foo' });

    expect(matches.map(({ start, end, line, col }) => ({ start, end, line, col }))).toEqual([
      { start: 0, end: 3, line: 0, col: 0 },
      { start: 12, end: 15, line: 1, col: 4 },
      { start: 16, end: 19, line: 1, col: 8 },
    ]);
  });

  test('ignores case unless match case is on', () => {
    expect(texts('Foo foo FOO', { pattern: 'foo' })).toEqual(['Foo', 'foo', 'FOO']);
    expect(texts('Foo foo FOO', { pattern: 'foo', matchCase: true })).toEqual(['foo']);
  });

  test('matches case with smart case once the pattern has a capital letter', () => {
    expect(texts('Foo foo FOO', { pattern: 'foo', smartCase: true })).toEqual([
      'Foo',
      'foo',
      'FOO',
    ]);
    expect(texts('Foo foo FOO', { pattern: 'Foo', smartCase: true })).toEqual(['Foo']);
    expect(texts('S s', { pattern: '\\S', isRegex: true, smartCase: true })).toEqual(['S', 's']);
  });

  test('treats regular expression syntax as plain text', () => {
    expect(texts('a.b axb (a.b)', { pattern: 'a.b' })).toEqual(['a.b', 'a.b']);
    expect(texts('1 + 1 = [2]', { pattern: '[2]' })).toEqual(['[2]']);
  });

  test('finds Japanese and Chinese text without tokenizing', () => {
    expect(texts('勤怠管理の勤怠データを検索', { pattern: '勤怠' })).toEqual(['勤怠', '勤怠']);
    expect(search('一行目\n通勤費の初期値', { pattern: '初期値' })[0]).toMatchObject({
      line: 1,
      col: 4,
    });
  });

  test('matches a multi-line pattern across LF and CRLF line endings', () => {
    expect(search('a\nb', { pattern: 'a\nb' })).toHaveLength(1);
    expect(search('a\r\nb', { pattern: 'a\nb' })).toHaveLength(1);
  });

  test('tells where an offset lies by line and column, with LF or CRLF endings', () => {
    const content = '\nab foo\r\nfoo bar\nx';
    const at = (offset: number) => positionAt(content, offset);

    expect(at(0)).toEqual({ line: 0, col: 0 });
    expect([at(4), at(7)]).toEqual([
      { line: 1, col: 3 },
      { line: 1, col: 6 },
    ]);
    expect(at(9)).toEqual({ line: 2, col: 0 });
    expect(at(content.length)).toEqual({ line: 3, col: 1 });
  });

  test('stops at the limit', () => {
    expect(search('a a a a a', { pattern: 'a' }, 3)).toHaveLength(3);
  });
});

describe('regular expression search', () => {
  test('keeps capture groups for the replacement', () => {
    const [match] = search('2024-01-15', { pattern: '(\\d{4})-(?<month>\\d{2})', isRegex: true });

    expect(match?.captures).toEqual(['2024-01', '2024', '01']);
    expect(match?.groups).toEqual({ month: '01' });
  });

  test('never matches across lines unless the pattern names a line break', () => {
    expect(texts('a 1\n2 b', { pattern: '\\d\\s+\\d', isRegex: true })).toEqual([]);
    expect(texts('"one\ntwo"', { pattern: '"[^"]*"', isRegex: true })).toEqual([]);
    expect(texts('a 1\n2 b', { pattern: '\\d\\n\\d', isRegex: true })).toEqual(['1\n2']);
  });

  test('anchors to each line, with LF or CRLF endings', () => {
    expect(texts('- a\n- b\nc', { pattern: '^- ', isRegex: true })).toEqual(['- ', '- ']);
    expect(texts('a;\r\nb;\r\n', { pattern: ';$', isRegex: true })).toEqual([';', ';']);
  });

  test('terminates on expressions that match the empty string', () => {
    expect(search('ab\n\ncd', { pattern: '^', isRegex: true }).map((match) => match.line)).toEqual([
      0, 1, 2,
    ]);
    // Same results as the native 'aab'.matchAll(/a*/gu)
    expect(texts('aab', { pattern: 'a*', isRegex: true })).toEqual(['aa', '', '']);
    expect(search('𠮷𠮷', { pattern: 'x*', isRegex: true }).map((match) => match.start)).toEqual([
      0, 2, 4,
    ]);
  });

  test('reports a syntax error instead of throwing', () => {
    const compiled = compileQuery({
      pattern: '(',
      isRegex: true,
      matchCase: false,
      wholeWord: false,
    });

    expect(compiled.ok).toBe(false);
  });
});

describe('whole word', () => {
  test('rejects matches inside a longer word', () => {
    expect(
      search('cat concat cat_ category cat.', { pattern: 'cat', wholeWord: true }),
    ).toHaveLength(2);
  });

  test('finds a later whole word after rejecting an overlapping partial one', () => {
    expect(
      search('xaba aba', { pattern: 'aba', wholeWord: true }).map((match) => match.start),
    ).toEqual([5]);
  });

  test('counts accented and non-Latin letters as part of a word', () => {
    expect(search('café', { pattern: 'caf', wholeWord: true })).toHaveLength(0);
    expect(search('привет мир', { pattern: 'мир', wholeWord: true })).toHaveLength(1);
  });

  test('treats Japanese and Chinese characters as word boundaries', () => {
    expect(search('共通IDでログイン', { pattern: 'ID', wholeWord: true })).toHaveLength(1);
    expect(search('サーバーIDを確認', { pattern: 'ID', wholeWord: true })).toHaveLength(1);
    expect(search('VALID ID', { pattern: 'ID', wholeWord: true })).toHaveLength(1);
    expect(search('の勤怠を', { pattern: '勤怠', wholeWord: true })).toHaveLength(1);
  });
});

describe('preview', () => {
  test('splits the line around the match and drops the indentation', () => {
    expect(search('    const value = compute();', { pattern: 'value' })[0]?.preview).toEqual({
      before: 'const ',
      inside: 'value',
      after: ' = compute();',
    });
  });

  test('keeps a short lead-in before a match far into a long line', () => {
    const line = `${'word '.repeat(2000)}needle${' tail'.repeat(2000)}`;
    const preview = search(line, { pattern: 'needle' })[0]!.preview;

    expect(preview.before.startsWith('…word')).toBe(true);
    expect(preview.before.length).toBeLessThanOrEqual(27);
    expect(preview.inside).toBe('needle');
    expect(
      preview.before.length + preview.inside.length + preview.after.length,
    ).toBeLessThanOrEqual(251);
  });

  test('measures the lead-in in columns, so that full-width text stays as short', () => {
    const preview = search(`${'あ'.repeat(40)}検索`, { pattern: '検索' })[0]!.preview;

    expect(preview.before).toBe(`…${'あ'.repeat(13)}`);
  });

  test('never cuts a character in two where it stops short', () => {
    const long = search(`${'a'.repeat(249)}🙂 tail`, { pattern: 'a+🙂', isRegex: true })[0]!;
    expect(long.preview.inside).toBe('a'.repeat(249));

    const lead = search(`x${'a'.repeat(248)}🙂`, { pattern: 'x' })[0]!;
    expect(lead.preview.after).toBe('a'.repeat(248));
  });

  test('shows only the first line of a multi-line match', () => {
    expect(search('say a\nb now', { pattern: 'a\nb' })[0]?.preview).toEqual({
      before: 'say ',
      inside: 'a',
      after: '',
    });
  });
});
