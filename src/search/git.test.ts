import { describe, expect, test } from '@rstest/core';

import { listChangedFiles, parseStatus } from './git';

describe('parseStatus', () => {
  test('reads the path of every changed file', () => {
    const status = ' M notes/a b.md\0M  staged.md\0?? 新規/メモ.md\0 D gone.md\0';

    expect(parseStatus(status, '')).toEqual([
      'notes/a b.md',
      'staged.md',
      '新規/メモ.md',
      'gone.md',
    ]);
  });

  test('skips the earlier path of a renamed file', () => {
    expect(parseStatus('R  new.md\0old.md\0 M other.md\0', '')).toEqual(['new.md', 'other.md']);
  });

  test('keeps the files inside the folder of the vault, relative to it', () => {
    const status = ' M vault/a.md\0?? vault/sub/b.md\0 M README.md\0 M vault-old/c.md\0';

    expect(parseStatus(status, 'vault/')).toEqual(['a.md', 'sub/b.md']);
  });

  test('finds nothing in a clean repository', () => {
    expect(parseStatus('', '')).toEqual([]);
  });
});

describe('listChangedFiles', () => {
  test('asks Git where the vault is in the repository', async () => {
    const git = async (args: string[]) =>
      args.includes('status') ? '?? docs/vault/a.md\0 M src/main.ts\0' : 'docs/vault/\n';

    expect(await listChangedFiles(git)).toEqual(['a.md']);
  });
});
