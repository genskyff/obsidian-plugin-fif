import { expect, test } from '@rstest/core';

import { extensionOf } from '@/search/files';
import { DEFAULT_SETTINGS, type Settings } from '@/settings';

import { createSearchStore, type SearchOptions } from './search';

/**
 * A store that has searched for `todo` in files that all hold it, with the paths it was told to
 * open since. Obsidian leaves out `data.csv`.
 */
const searched = async (
  paths: string[],
  settings: Partial<Settings> = {},
  options: Partial<SearchOptions> = {},
) => {
  const opened: string[] = [];
  const store = createSearchStore(
    {
      listFiles: async () => paths.map((path) => ({ path, extension: extensionOf(path), size: 4 })),
      read: async () => 'todo',
      openFiles: () => [],
      findRepository: async () => false,
      changedFiles: async () => [],
      loadIgnoreRules: async () => () => false,
      isExcludedByObsidian: (path) => path === 'data.csv',
      reservedFolders: [],
      open: (path) => {
        opened.push(path);
      },
      rewrite: async () => null,
      confirm: async () => false,
      notify: () => {},
    },
    { ...DEFAULT_SETTINGS, ...settings },
    [],
  );
  store.getState().setOptions({ pattern: 'todo', ...options });
  store.getState().search('now');
  await new Promise<void>((resolve) => {
    const stop = store.subscribe(({ status }) => {
      if (status === 'done') {
        stop();
        resolve();
      }
    });
  });

  return { store, opened };
};

/** The files with results in a vault of two files */
const search = async (settings: Partial<Settings>, options: Partial<SearchOptions> = {}) => {
  const { store } = await searched(['data.csv', 'note.md'], settings, options);
  return store.getState().files.map(({ path }) => path);
};

test('leaves out what Obsidian excludes only with the setting on and the exclude rules in use', async () => {
  expect(await search({})).toEqual(['data.csv', 'note.md']);
  expect(await search({ followObsidian: true })).toEqual(['note.md']);
  expect(await search({ followObsidian: true }, { useExcludeRules: false })).toEqual([
    'data.csv',
    'note.md',
  ]);
});

test('leaves out the excluded files of the settings, but for their exceptions', async () => {
  expect(await search({ exclude: '*.csv' })).toEqual(['note.md']);
  expect(await search({ exclude: '*.csv, !data.csv' })).toEqual(['data.csv', 'note.md']);
  expect(await search({ exclude: '!*.csv', followObsidian: true })).toEqual([
    'data.csv',
    'note.md',
  ]);
  expect(await search({ exclude: '*.csv' }, { useExcludeRules: false })).toEqual([
    'data.csv',
    'note.md',
  ]);
});

test('goes through the results of a hidden file without opening it', async () => {
  const { store, opened } = await searched(['.hidden.md', 'note.md']);
  const { step } = store.getState();

  step(1);
  expect(store.getState().selected).toEqual({ path: '.hidden.md', index: 0 });
  expect(opened).toEqual([]);

  step(1);
  expect(opened).toEqual(['note.md']);
});
