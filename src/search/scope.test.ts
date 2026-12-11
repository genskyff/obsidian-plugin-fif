import { describe, expect, test } from '@rstest/core';

import { isHidden } from './files';
import { compileIgnoreFiles } from './ignore';
import { compileScope } from './scope';

const FILES = [
  'a.md',
  'b.txt',
  'skip.txt',
  'debug.log',
  'ignored/c.md',
  'ignored/keep/d.md',
  'notes/e.md',
  'notes/skip.txt',
  'notes/sub/f.md',
  'notes/sub/g.log',
  'archive/h.md',
  'archive/pinned/i.md',
  'archive/pinned/j.log',
  'x/ignored/k.md',
  'x/y.md',
  '.hidden.md',
  '.hid/l.md',
  '.hid/sub/m.md',
  'notes/.secret/p.md',
  'notes/.q.md',
  'notes/.DS_Store',
  '.git/config',
  '.git/hooks/pre-commit',
  'x/.git/HEAD',
  '.obsidian/app.json',
  '.obsidian/snippets/n.css',
  '.trash/o.md',
].sort();

interface Rules {
  include?: string;
  exclude?: string;
  /** The exclude setting, or `null` for a search that turns the exclude rules off */
  setting?: string | null;
  isExcludedByObsidian?: (path: string) => boolean;
}

const scopeOf = ({ include = '', exclude = '', setting = '', isExcludedByObsidian }: Rules) =>
  compileScope({
    include,
    exclude,
    standing:
      setting === null
        ? null
        : {
            exclude: setting,
            reservedFolders: ['.obsidian', '.trash'],
            isIgnored: compileIgnoreFiles(['ignored/\nskip.txt\n*.log\n']),
            isExcludedByObsidian: isExcludedByObsidian ?? null,
          },
  });

const covered = (rules: Rules) => FILES.filter(scopeOf(rules).covers);

// Unless they involve Obsidian, the expected results are what ripgrep 16 finds among these files
// when it is run with the options that VS Code 1.145 builds for such a search
describe('compileScope', () => {
  test('covers hidden files, but not what the ignore files and the reserved folders hold', () => {
    expect(covered({})).toEqual([
      '.hid/l.md',
      '.hid/sub/m.md',
      '.hidden.md',
      'a.md',
      'archive/h.md',
      'archive/pinned/i.md',
      'b.txt',
      'notes/.q.md',
      'notes/.secret/p.md',
      'notes/e.md',
      'notes/sub/f.md',
      'x/y.md',
    ]);
  });

  test('only goes by the fields of the search when it turns the exclude rules off', () => {
    expect(covered({ include: '*.md', exclude: 'notes', setting: null })).toEqual([
      '.hid/l.md',
      '.hid/sub/m.md',
      '.hidden.md',
      '.trash/o.md',
      'a.md',
      'archive/h.md',
      'archive/pinned/i.md',
      'ignored/c.md',
      'ignored/keep/d.md',
      'x/ignored/k.md',
      'x/y.md',
    ]);
    expect(covered({ include: '.DS_Store', setting: null })).toEqual(['notes/.DS_Store']);
  });

  test('lets a pattern to include override the ignore files for what it matches', () => {
    expect(covered({ include: '*.txt' })).toEqual(['b.txt', 'notes/skip.txt', 'skip.txt']);
    expect(covered({ include: 'ignored' })).toEqual([
      'ignored/c.md',
      'ignored/keep/d.md',
      'x/ignored/k.md',
    ]);
    // No pattern names the ignored folder on the way
    expect(covered({ include: 'keep' })).toEqual([]);
    expect(covered({ include: './ignored/keep' })).toEqual(['ignored/keep/d.md']);
  });

  test('lets the patterns to exclude win over the patterns to include', () => {
    expect(covered({ include: 'notes', exclude: '*.md' })).toEqual([
      'notes/skip.txt',
      'notes/sub/g.log',
    ]);
    expect(covered({ include: 'notes', setting: '*.md' })).toEqual([
      'notes/skip.txt',
      'notes/sub/g.log',
    ]);
    expect(covered({ include: '.git' })).toEqual([]);
    expect(covered({ include: '.DS_Store' })).toEqual([]);
  });

  test('searches an exception of the exclude setting whatever leaves it out', () => {
    expect(covered({ setting: 'archive, !archive/pinned' })).toEqual([
      '.hid/l.md',
      '.hid/sub/m.md',
      '.hidden.md',
      'a.md',
      'archive/pinned/i.md',
      'archive/pinned/j.log',
      'b.txt',
      'notes/.q.md',
      'notes/.secret/p.md',
      'notes/e.md',
      'notes/sub/f.md',
      'x/y.md',
    ]);
    expect(covered({ setting: '!ignored/keep' })).toEqual([
      '.hid/l.md',
      '.hid/sub/m.md',
      '.hidden.md',
      'a.md',
      'archive/h.md',
      'archive/pinned/i.md',
      'b.txt',
      'ignored/keep/d.md',
      'notes/.q.md',
      'notes/.secret/p.md',
      'notes/e.md',
      'notes/sub/f.md',
      'x/y.md',
    ]);
    expect(covered({ setting: '!archive/pinned', exclude: '*.md' })).toEqual([
      'archive/pinned/i.md',
      'archive/pinned/j.log',
      'b.txt',
    ]);
    // It still has to match the patterns to include
    expect(covered({ setting: '!skip.txt', include: 'notes' })).toEqual([
      'notes/.q.md',
      'notes/.secret/p.md',
      'notes/e.md',
      'notes/skip.txt',
      'notes/sub/f.md',
      'notes/sub/g.log',
    ]);
  });

  test('keeps a reserved folder closed to an exception that does not name it', () => {
    expect(covered({ setting: '!*.md' })).toEqual([
      '.hid/l.md',
      '.hid/sub/m.md',
      '.hidden.md',
      'a.md',
      'archive/h.md',
      'archive/pinned/i.md',
      'b.txt',
      'ignored/c.md',
      'ignored/keep/d.md',
      'notes/.q.md',
      'notes/.secret/p.md',
      'notes/e.md',
      'notes/sub/f.md',
      'x/ignored/k.md',
      'x/y.md',
    ]);
    expect(covered({ setting: '!.git/hooks' })).toEqual([
      '.git/hooks/pre-commit',
      '.hid/l.md',
      '.hid/sub/m.md',
      '.hidden.md',
      'a.md',
      'archive/h.md',
      'archive/pinned/i.md',
      'b.txt',
      'notes/.q.md',
      'notes/.secret/p.md',
      'notes/e.md',
      'notes/sub/f.md',
      'x/y.md',
    ]);
    expect(covered({ setting: '!{.git,x}/hooks' })).toEqual(covered({ setting: '!.git/hooks' }));
    expect(covered({ setting: '!.git', include: 'x' })).toEqual([
      'x/.git/HEAD',
      'x/ignored/k.md',
      'x/y.md',
    ]);
  });

  test('leaves out what Obsidian excludes, but for the exceptions', () => {
    const isExcludedByObsidian = (path: string) => isHidden(path) || path.endsWith('.md');

    expect(covered({ isExcludedByObsidian })).toEqual(['b.txt']);
    expect(covered({ isExcludedByObsidian, setting: '!.hid, !notes/e.md' })).toEqual([
      '.hid/l.md',
      '.hid/sub/m.md',
      'b.txt',
      'notes/e.md',
    ]);
    expect(covered({ isExcludedByObsidian, include: '*.md' })).toEqual([]);
  });

  test('walks the folders in which it can cover hidden files', () => {
    const walked = (rules: Rules) =>
      ['', '.hid', 'notes', 'ignored', '.git', '.obsidian'].filter(scopeOf(rules).walks);

    expect(walked({})).toEqual(['', '.hid', 'notes']);
    expect(walked({ exclude: '.hid' })).toEqual(['', 'notes']);
    expect(walked({ setting: '!.git/hooks' })).toEqual(['', '.hid', 'notes', 'ignored', '.git']);
    expect(walked({ setting: null })).toEqual([
      '',
      '.hid',
      'notes',
      'ignored',
      '.git',
      '.obsidian',
    ]);
    expect(walked({ isExcludedByObsidian: isHidden })).toEqual([]);
  });
});
