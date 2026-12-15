import { afterEach, expect, rs, test } from '@rstest/core';

import { extensionOf } from '@/search/files';
import { DEFAULT_SETTINGS, type Settings } from '@/settings';

import {
  createSearchStore,
  type SearchHost,
  type SearchOptions,
  type SearchState,
  type SearchStore,
} from './search';

afterEach(() => {
  rs.useRealTimers();
});

const until = (store: SearchStore, isThere: (state: SearchState) => boolean) =>
  new Promise<void>((resolve) => {
    const stop = store.subscribe((state) => {
      if (isThere(state)) {
        stop();
        resolve();
      }
    });
  });

/**
 * A store that has searched for `todo` in files that all hold it, with the paths it was told to
 * open since. Obsidian leaves out `data.csv`.
 */
const searched = async (
  paths: string[],
  settings: Partial<Settings> = {},
  options: Partial<SearchOptions> = {},
  host: Partial<SearchHost> = {},
) => {
  const opened: string[] = [];
  const store = createSearchStore(
    {
      listFiles: async () => paths.map((path) => ({ path, extension: extensionOf(path), size: 4 })),
      forgetFiles: () => {},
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
      ...host,
    },
    { ...DEFAULT_SETTINGS, ...settings },
    [],
  );
  store.getState().setOptions({ pattern: 'todo', ...options });
  store.getState().search('now');
  await until(store, ({ status }) => status === 'done');

  return { store, opened };
};

/** The files with results in a vault of two files */
const search = async (settings: Partial<Settings>, options: Partial<SearchOptions> = {}) => {
  const { store } = await searched(['data.csv', 'note.md'], settings, options);
  return store.getState().files.map(({ path }) => path);
};

/** A store that has searched `files` for `old`, which a replacement turns into `new` */
const replacing = async (files: Record<string, string>, settings: Partial<Settings> = {}) => {
  const { store } = await searched(
    Object.keys(files),
    settings,
    { pattern: 'old', replacement: 'new' },
    {
      read: async (path) => files[path]!,
      rewrite: async (path, plan) => {
        // The time that writing a file takes
        await new Promise((resolve) => setTimeout(resolve));
        const planned = plan(files[path]!);
        if (planned) {
          files[path] = planned.content;
        }
        return planned;
      },
      confirm: async () => true,
    },
  );
  return store;
};

const listed = (store: SearchStore) =>
  store.getState().files.map(({ path, matches }) => `${path}: ${matches.length}`);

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

test('searches only the open files, by their exact names, without a walk for hidden ones', async () => {
  // The same name to the eye, composed and not
  const paths = ['café.md', 'café.md'];
  let walksRoot = true;
  const { store } = await searched(
    paths,
    {},
    { onlyOpen: true },
    {
      listFiles: async (walks) => {
        walksRoot = walks('');
        return paths.map((path) => ({ path, extension: 'md', size: 4 }));
      },
      openFiles: () => ['café.md'],
    },
  );

  expect(store.getState().files.map(({ path }) => path)).toEqual(['café.md']);
  expect(walksRoot).toBe(false);
});

test('counts the files that it could not read', async () => {
  const { store } = await searched(
    ['locked.md', 'note.md'],
    {},
    {},
    {
      read: async (path) => {
        if (path === 'locked.md') {
          throw new Error('EACCES');
        }
        return 'todo';
      },
    },
  );

  expect(listed(store)).toEqual(['note.md: 1']);
  expect(store.getState().unread).toBe(1);
});

test('searches while typing only for a text that is still the one it was scheduled for', async () => {
  let reads = 0;
  const { store } = await searched(
    ['note.md'],
    {},
    {},
    {
      read: async () => {
        reads++;
        return 'todo';
      },
    },
  );
  const { setOptions, search } = store.getState();
  rs.useFakeTimers();

  setOptions({ pattern: 'to' });
  search('typing');
  // A composition changes the text without asking for a search
  setOptions({ pattern: 'tod' });
  await rs.advanceTimersByTimeAsync(1000);
  expect(reads).toBe(1);

  search('typing');
  await rs.advanceTimersByTimeAsync(1000);
  expect(reads).toBe(2);
});

test('remembers a text searched for at once, and a typed one only after it has stayed', async () => {
  let listings = 0;
  const { store } = await searched(
    ['note.md'],
    {},
    {},
    {
      forgetFiles: () => {
        listings++;
      },
    },
  );
  const { setOptions, search } = store.getState();
  expect(store.getState().history).toEqual(['todo']);
  rs.useFakeTimers();

  setOptions({ pattern: 'to' });
  search('typing');
  await rs.advanceTimersByTimeAsync(1000);
  setOptions({ pattern: 'tod' });
  search('typing');
  await rs.advanceTimersByTimeAsync(1000);
  expect(store.getState().history).toEqual(['todo']);

  await rs.advanceTimersByTimeAsync(2000);
  expect(store.getState().history).toEqual(['todo', 'tod']);
  // Only the search that was asked for at once had the files listed anew
  expect(listings).toBe(1);
});

test('does not dismiss a row while a replacement runs', async () => {
  const files = { 'a.md': 'old', 'b.md': 'old' };
  const store = await replacing(files);
  const { replace, dismiss } = store.getState();

  const done = replace('all');
  await until(store, (state) => state.replacing);
  dismiss({ path: 'b.md', index: null });
  expect(listed(store)).toEqual(['a.md: 1', 'b.md: 1']);

  await done;
  expect(files).toEqual({ 'a.md': 'new', 'b.md': 'new' });
  expect(listed(store)).toEqual([]);
});

test('keeps the list within the maximum results after a replacement', async () => {
  const files = { 'a.md': 'old old old old old' };
  const store = await replacing(files, { maxResults: 3 });
  expect(listed(store)).toEqual(['a.md: 3']);

  await store.getState().replace({ path: 'a.md', index: 0 });
  expect(files['a.md']).toBe('new old old old old');
  expect(listed(store)).toEqual(['a.md: 3']);
});

test('skips a file that turned binary since the search', async () => {
  const files = { 'a.md': 'old' };
  const store = await replacing(files);

  files['a.md'] = 'old\n\0';
  await store.getState().replace({ path: 'a.md', index: 0 });
  expect(files['a.md']).toBe('old\n\0');
});

test('only looks at the changed files where there is a repository to ask', async () => {
  const withGit = await searched(
    ['a.md', 'b.md'],
    {},
    { onlyChanged: true },
    { findRepository: async () => true, changedFiles: async () => ['b.md'] },
  );
  expect(listed(withGit.store)).toEqual(['b.md: 1']);
  expect(withGit.store.getState().onlyChanged).toBe(true);

  const withoutGit = await searched(
    ['a.md', 'b.md'],
    {},
    { onlyChanged: true },
    { changedFiles: () => Promise.reject(new Error('asked without a repository')) },
  );
  expect(listed(withoutGit.store)).toEqual(['a.md: 1', 'b.md: 1']);
  expect(withoutGit.store.getState().onlyChanged).toBe(false);
});

test('asks to delete when the replacement is empty', async () => {
  const actions: string[] = [];
  const ask = async (replacement: string) => {
    const { store } = await searched(
      ['a.md', 'b.md'],
      {},
      { replacement },
      {
        confirm: async ({ action }) => {
          actions.push(action);
          return false;
        },
      },
    );
    await store.getState().replace('all');
  };

  await ask('');
  await ask('done');
  expect(actions).toEqual(['Delete', 'Replace']);
});

test('goes by the latest check for a repository, whichever answers last', async () => {
  const answers: ((found: boolean) => void)[] = [];
  const { store } = await searched(
    ['a.md'],
    {},
    {},
    {
      findRepository: () =>
        new Promise((resolve) => {
          answers.push(resolve);
        }),
    },
  );
  store.getState().checkRepository();

  answers[1]!(true);
  answers[0]!(false);
  await new Promise((resolve) => setTimeout(resolve));
  expect(store.getState().canSearchChanged).toBe(true);
});
