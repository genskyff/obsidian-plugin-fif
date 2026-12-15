import { createStore } from 'zustand/vanilla';

import { t } from '@/i18n';
import { type FileMatches, searchFiles, type SearchSource } from '@/search/engine';
import { isHidden, looksBinary } from '@/search/files';
import { findMatches, type Match } from '@/search/matcher';
import { type CompiledQuery, compileQuery } from '@/search/query';
import { planReplacement, relocate, type ReplacementPlan, shiftOffset } from '@/search/replace';
import { compileScope, type Scope } from '@/search/scope';
import { folderPaths, isUnder } from '@/search/tree';
import type { Settings } from '@/settings';

/** What to search for, and where */
export interface SearchCriteria {
  pattern: string;
  isRegex: boolean;
  matchCase: boolean;
  wholeWord: boolean;
  include: string;
  exclude: string;
  /** Search only the files that are open in a tab */
  onlyOpen: boolean;
  /** Search only the files with changes that are not committed */
  onlyChanged: boolean;
  /** Also go by the exclude settings and the ignore files of the vault */
  useExcludeRules: boolean;
}

/** What a view remembers with the workspace layout */
export interface SearchOptions extends SearchCriteria {
  showDetails: boolean;
  showReplace: boolean;
  replacement: string;
  preserveCase: boolean;
  /** List the results under their folders, instead of file by file */
  asTree: boolean;
}

/**
 * A row of the result list: a folder, whose path ends with a slash, a file, or the match at
 * `index` of that file
 */
export interface Selection {
  path: string;
  index: number | null;
}

export interface OpenOptions {
  /** Move the keyboard focus to the opened file */
  focus: boolean;
  newTab: boolean;
}

export interface Question {
  title: string;
  message: string;
  /** Names the button that agrees */
  action: string;
}

export interface SearchHost extends SearchSource {
  /** Lists the files anew the next time, in case it kept what it found a moment ago */
  forgetFiles: () => void;
  /** The files that are open in a tab, none of them hidden */
  openFiles: () => string[];
  /** Checks whether Git is installed and the vault is in one of its repositories */
  findRepository: () => Promise<boolean>;
  /**
   * The files with changes that are not committed, asked for only where `findRepository` found a
   * repository. Rejects when there is no telling.
   */
  changedFiles: () => Promise<string[]>;
  /**
   * Resolves with a test for the paths that the ignore files of the vault leave out. The path of
   * a folder ends with a slash.
   */
  loadIgnoreRules: () => Promise<(path: string) => boolean>;
  /** Whether the search of Obsidian itself leaves the file out */
  isExcludedByObsidian: (path: string) => boolean;
  /** The folders that Obsidian keeps for itself in the vault */
  reservedFolders: string[];
  open: (path: string, match: Match | null, options: OpenOptions) => void;
  /**
   * Changes a file as `plan` decides from its current content, and resolves with that plan.
   * Resolves with `null` when nothing was written: the file is gone, or `plan` refused.
   */
  rewrite: (
    path: string,
    plan: (content: string) => ReplacementPlan | null,
  ) => Promise<ReplacementPlan | null>;
  confirm: (question: Question) => Promise<boolean>;
  notify: (message: string) => void;
}

export interface SearchState extends SearchOptions {
  settings: Settings;
  status: 'idle' | 'searching' | 'done';
  /** Why the pattern cannot be searched for, such as a syntax error in a regular expression */
  error: string | null;
  files: FileMatches[];
  /** The query that found `files`, which is not the one in the search field while it is edited */
  searched: CompiledQuery | null;
  limitHit: boolean;
  /** How many files the search could not read */
  unread: number;
  replacing: boolean;
  collapsed: ReadonlySet<string>;
  selected: Selection | null;
  /** Counts the searches that replaced the result list, as opposed to refreshing it */
  generation: number;
  /** Counts the requests to move the keyboard focus to the search field */
  focusRequest: number;
  /** Counts the requests to scroll the selected row into view */
  revealRequest: number;
  /** The patterns searched for so far, the latest one last */
  history: string[];
  /** Whether a search can be told to only look at the changed files */
  canSearchChanged: boolean;

  setOptions: (options: Partial<SearchOptions>) => void;
  setSettings: (settings: Settings) => void;
  /**
   * Starts a search for the current options: at once, or after a pause in typing, unless the
   * settings ask to wait for the Enter key.
   */
  search: (when: 'now' | 'typing') => void;
  /** Repeats the last search, keeping the list where it is until the new results are complete */
  refresh: () => void;
  /** Checks again for a Git repository, which may have been made since, or Git installed */
  checkRepository: () => void;
  clear: () => void;
  toggleCollapsed: (path: string) => void;
  /** Collapsing first hides the matches of every file, and the next time the folders as well */
  setAllCollapsed: (collapsed: boolean) => void;
  select: (selection: Selection | null) => void;
  open: (selection: Selection, options: OpenOptions) => void;
  /** Shows a match while the user moves through the list with the keyboard */
  preview: (selection: Selection) => void;
  /**
   * Selects the match after or before the selected one, going around at the ends of the list, and
   * opens it unless its file is hidden
   */
  step: (delta: 1 | -1) => void;
  /** Takes a row out of the list until the next search, so that nothing replaces its matches */
  dismiss: (selection: Selection) => void;
  /** Replaces the match of a row, the listed matches of a file or folder row, or all of them */
  replace: (target: Selection | 'all') => Promise<void>;
  requestFocus: () => void;
}

export type SearchStore = ReturnType<typeof createSearchStore>;

export const DEFAULT_OPTIONS: SearchOptions = {
  pattern: '',
  isRegex: false,
  matchCase: false,
  wholeWord: false,
  include: '',
  exclude: '',
  onlyOpen: false,
  onlyChanged: false,
  useExcludeRules: true,
  showDetails: false,
  showReplace: true,
  replacement: '',
  preserveCase: false,
  asTree: false,
};

const SEARCH_DELAY = 300;
// How long a text has to stay before it counts as searched for, when no key asked for the search
const HISTORY_DELAY = 2000;
const HISTORY_SIZE = 50;

const NO_RESULTS = {
  files: [],
  searched: null,
  limitHit: false,
  unread: 0,
  selected: null,
} satisfies Partial<SearchState>;

const nextGeneration = ({ generation }: SearchState) => ({ generation: generation + 1 });

// Git names a file in composed form, whichever form its name has on disk
const compose = (path: string) => path.normalize('NFC');

export const countMatches = (files: FileMatches[]) =>
  files.reduce((count, file) => count + file.matches.length, 0);

/** The selection, moved to the last match of its file when its own row is gone */
const keepSelection = (files: FileMatches[], selected: Selection | null): Selection | null => {
  const file = selected && files.find(({ path }) => isUnder(path, selected.path));
  if (!selected || !file) {
    return null;
  }
  return selected.index === null
    ? selected
    : { path: selected.path, index: Math.min(selected.index, file.matches.length - 1) };
};

/**
 * Names each match by what its row shows, and by its rank among the rows of the file that show
 * the same. Unlike a position, such a name survives changes elsewhere in the file.
 */
const nameRows = (matches: Match[]) => {
  const seen = new Map<string, number>();
  return matches.map(({ preview: { before, inside, after } }) => {
    const text = `${before}\n${inside}\n${after}`;
    const rank = seen.get(text) ?? 0;
    seen.set(text, rank + 1);
    return `${rank}\n${text}`;
  });
};

export const createSearchStore = (host: SearchHost, settings: Settings, history: string[]) => {
  let running: AbortController | null = null;
  let timer: number | undefined;
  let remembering: number | undefined;
  /** Whether Git is there to ask about the changed files, as last checked */
  let repository: Promise<boolean>;
  // What the last search looked for; the fields may have been edited since
  let criteria: SearchCriteria | null = null;
  // The matches that the user took out of the list, by file
  let dismissed = new Map<string, Match[]>();

  /** Leaves the dismissed matches out of newly `found` results, going by the rows `listed` so far */
  const withoutDismissed = (listed: FileMatches[], found: FileMatches[]) => {
    if (dismissed.size === 0) {
      return found;
    }
    const previous = dismissed;
    dismissed = new Map();

    return found.flatMap((file) => {
      const hidden = previous.get(file.path);
      if (!hidden) {
        return [file];
      }
      const shown = listed.find(({ path }) => path === file.path)?.matches ?? [];
      const before = [...shown, ...hidden].sort((a, b) => a.start - b.start);
      const names = nameRows(before);
      const hiddenNames = new Set(names.filter((_, index) => hidden.includes(before[index]!)));

      const namesNow = nameRows(file.matches);
      const isHidden = (_: Match, index: number) => hiddenNames.has(namesNow[index]!);
      const stillHidden = file.matches.filter(isHidden);
      if (stillHidden.length > 0) {
        dismissed.set(file.path, stillHidden);
      }
      const matches = file.matches.filter((match, index) => !isHidden(match, index));
      return matches.length > 0 ? [{ path: file.path, matches }] : [];
    });
  };

  /** Tells which files a search covers */
  const resolveScope = async (
    { include, exclude, onlyOpen, onlyChanged, useExcludeRules }: SearchCriteria,
    settings: Settings,
  ): Promise<Scope> => {
    const limits: ((path: string) => boolean)[] = [];
    if (onlyOpen) {
      const open = new Set(host.openFiles());
      limits.push((path) => open.has(path));
    }
    if (onlyChanged) {
      const changed = new Set((await host.changedFiles()).map(compose));
      limits.push((path) => changed.has(compose(path)));
    }
    const scope = compileScope({
      include,
      exclude,
      standing: useExcludeRules
        ? {
            exclude: settings.exclude,
            reservedFolders: host.reservedFolders,
            isIgnored: await host.loadIgnoreRules(),
            isExcludedByObsidian: settings.followObsidian ? host.isExcludedByObsidian : null,
          }
        : null,
    });

    return {
      // No open file is hidden, so there is nothing to walk for
      walks: onlyOpen ? () => false : scope.walks,
      covers: (path) => limits.every((limit) => limit(path)) && scope.covers(path),
    };
  };

  const cancelTimer = () => {
    window.clearTimeout(timer);
    timer = undefined;
  };

  return createStore<SearchState>((set, get) => {
    const run = async (cause: 'now' | 'typing' | 'refresh') => {
      const keepList = cause === 'refresh';
      running?.abort();
      running = null;

      if (!keepList) {
        const {
          pattern,
          isRegex,
          matchCase,
          wholeWord,
          include,
          exclude,
          onlyOpen,
          onlyChanged,
          useExcludeRules,
        } = get();
        criteria = {
          pattern,
          isRegex,
          matchCase,
          wholeWord,
          include,
          exclude,
          onlyOpen,
          onlyChanged,
          useExcludeRules,
        };
        dismissed.clear();
        window.clearTimeout(remembering);
        if (pattern !== '') {
          const remember = () =>
            set(({ history }) => ({
              history: [...history.filter((past) => past !== pattern), pattern].slice(
                -HISTORY_SIZE,
              ),
            }));
          // A search made while typing may be for the beginning of a longer text
          if (cause === 'typing') {
            remembering = window.setTimeout(remember, HISTORY_DELAY);
          } else {
            remember();
          }
        }
        // Asked for by hand, a search must not miss a file that was made a moment ago
        if (cause === 'now') {
          host.forgetFiles();
        }
      }
      if (!criteria) {
        return;
      }
      const { pattern } = criteria;
      const { settings } = get();
      const { smartCase, maxResults } = settings;

      if (pattern === '') {
        set((state) => ({ status: 'idle', error: null, ...NO_RESULTS, ...nextGeneration(state) }));
        return;
      }
      const compiled = compileQuery({ ...criteria, smartCase });
      if (!compiled.ok) {
        set((state) => ({
          status: 'idle',
          error: t.invalidRegex(compiled.reason),
          ...NO_RESULTS,
          ...nextGeneration(state),
        }));
        return;
      }

      const { query } = compiled;
      const { signal } = (running = new AbortController());
      // A refresh is not announced: the list is complete, only possibly out of date
      set({ error: null, ...(!keepList && { status: 'searching' }) });

      let scope: Scope;
      try {
        if (criteria.onlyChanged) {
          const hasRepository = await repository;
          // A search that started meanwhile has its own criteria by now
          if (signal.aborted) {
            return;
          }
          // Without Git to ask there is no toggle, so nothing would turn this off again
          if (!hasRepository) {
            criteria = { ...criteria, onlyChanged: false };
            set({ onlyChanged: false });
          }
        }
        scope = await resolveScope(criteria, settings);
      } catch (failure) {
        // Searching everywhere instead would list files that the user means to leave alone
        if (!signal.aborted) {
          const reason = failure instanceof Error ? failure.message : t.unknown;
          set((state) => ({
            status: 'idle',
            error: t.unknownScope(reason),
            ...NO_RESULTS,
            ...nextGeneration(state),
          }));
        }
        return;
      }
      if (signal.aborted) {
        return;
      }

      // The previous results stay on screen until the first new ones arrive
      const found: FileMatches[] = [];
      const { limitHit, unread } = await searchFiles(
        host,
        { query, scope, maxResults },
        signal,
        (batch) => {
          const isFirst = found.length === 0;
          found.push(...batch);
          if (keepList) {
            return;
          }
          const files = withoutDismissed(get().files, [...found]);
          set((state) => ({
            files,
            searched: query,
            ...(isFirst && {
              limitHit: false,
              unread: 0,
              selected: null,
              collapsed: new Set<string>(),
              ...nextGeneration(state),
            }),
          }));
        },
      );
      if (signal.aborted) {
        return;
      }

      const files = withoutDismissed(get().files, found);
      set({
        status: 'done',
        files,
        searched: query,
        limitHit,
        unread,
        selected: keepSelection(files, get().selected),
      });
    };

    const checkRepository = () => {
      const check = host.findRepository();
      repository = check;
      void check.then((canSearchChanged) => {
        // A check that a later one has replaced answers for a time that is over
        if (check === repository) {
          set({ canSearchChanged });
        }
      });
    };
    checkRepository();

    return {
      ...DEFAULT_OPTIONS,
      settings,
      status: 'idle',
      error: null,
      replacing: false,
      collapsed: new Set(),
      generation: 0,
      focusRequest: 0,
      revealRequest: 0,
      history,
      canSearchChanged: false,
      ...NO_RESULTS,

      setOptions: (options) => set(options),

      setSettings: (settings) => {
        const previous = get().settings;
        set({ settings });
        if (
          settings.smartCase !== previous.smartCase ||
          settings.exclude !== previous.exclude ||
          settings.followObsidian !== previous.followObsidian ||
          settings.maxResults !== previous.maxResults
        ) {
          get().refresh();
        }
      },

      search: (when) => {
        if (when === 'now') {
          cancelTimer();
          void run('now');
        } else if (!get().settings.searchOnEnter) {
          cancelTimer();
          const { pattern, include, exclude } = get();
          timer = window.setTimeout(() => {
            timer = undefined;
            const typed = get();
            // A text that changed since without asking for a search is still being composed
            if (
              typed.pattern === pattern &&
              typed.include === include &&
              typed.exclude === exclude
            ) {
              void run('typing');
            }
          }, SEARCH_DELAY);
        }
      },

      checkRepository,

      refresh: () => {
        const { status, replacing } = get();
        // A search that is about to start brings the list up to date anyway, and so does the
        // refresh at the end of a replacement
        if (timer === undefined && status !== 'idle' && !replacing) {
          void run('refresh');
        }
      },

      clear: () => {
        cancelTimer();
        window.clearTimeout(remembering);
        running?.abort();
        running = null;
        criteria = null;
        dismissed.clear();
        set((state) => ({
          pattern: '',
          status: 'idle',
          error: null,
          ...NO_RESULTS,
          ...nextGeneration(state),
        }));
      },

      toggleCollapsed: (path) =>
        set(({ collapsed }) => {
          const next = new Set(collapsed);
          if (!next.delete(path)) {
            next.add(path);
          }
          return { collapsed: next };
        }),

      setAllCollapsed: (collapse) =>
        set(({ files, collapsed }) => {
          if (!collapse) {
            return { collapsed: new Set<string>() };
          }
          const paths = files.map((file) => file.path);
          const folders = paths.every((path) => collapsed.has(path))
            ? paths.flatMap(folderPaths)
            : [];
          return { collapsed: new Set([...collapsed, ...paths, ...folders]) };
        }),

      select: (selected) => set({ selected }),

      open: ({ path, index }, options) => {
        const file = get().files.find((candidate) => candidate.path === path);
        host.open(path, (index !== null && file?.matches[index]) || null, options);
      },

      preview: (selection) => {
        // Only the notes of the vault open inside the app; anything else would launch its default
        // application
        if (
          selection.index !== null &&
          selection.path.endsWith('.md') &&
          !isHidden(selection.path)
        ) {
          get().open(selection, { focus: false, newTab: false });
        }
      },

      step: (delta) => {
        const { files, selected, collapsed } = get();
        const rows = files.flatMap(({ path, matches }) =>
          matches.map((_, index) => ({ path, index })),
        );
        if (rows.length === 0) {
          return;
        }

        let next = delta === 1 ? 0 : rows.length - 1;
        if (selected) {
          const at = rows.findIndex(
            ({ path, index }) => isUnder(path, selected.path) && index === (selected.index ?? 0),
          );
          // Going down from the row of a file or folder leads to its first match
          const from = selected.index === null && delta === 1 ? at - 1 : at;
          next = (from + delta + rows.length) % rows.length;
        }

        const target = rows[next]!;
        const around = new Set([target.path, ...folderPaths(target.path)]);
        set(({ revealRequest }) => ({
          selected: target,
          collapsed: new Set([...collapsed].filter((path) => !around.has(path))),
          revealRequest: revealRequest + 1,
        }));
        // On the way through the list, a hidden file is not worth launching its application for
        if (!isHidden(target.path)) {
          get().open(target, { focus: true, newTab: false });
        }
      },

      dismiss: ({ path, index }) => {
        const { files, selected, replacing } = get();
        // What a replacement takes was settled when it started
        if (replacing) {
          return;
        }
        const next = files.flatMap((file) => {
          if (!isUnder(file.path, path)) {
            return [file];
          }
          const gone = index === null ? file.matches : file.matches.slice(index, index + 1);
          const matches = file.matches.filter((match) => !gone.includes(match));
          dismissed.set(file.path, [...(dismissed.get(file.path) ?? []), ...gone]);
          return matches.length > 0 ? [{ path: file.path, matches }] : [];
        });
        set({ files: next, selected: keepSelection(next, selected) });
      },

      replace: async (target) => {
        const state = get();
        const { files, searched: query, generation, replacement, preserveCase } = state;
        if (!query || state.replacing) {
          return;
        }

        // What is listed now is what gets replaced, whatever the list turns into meanwhile
        let targets = files;
        if (target !== 'all') {
          const { path, index } = target;
          if (index === null) {
            targets = files.filter((file) => isUnder(file.path, path));
          } else {
            const match = files.find((file) => file.path === path)?.matches[index];
            targets = match ? [{ path, matches: [match] }] : [];
          }
        }
        // A list that is still filling up is no basis for replacing everything
        if (targets.length === 0 || (target === 'all' && state.status === 'searching')) {
          return;
        }

        // More than one file at a time takes a second look
        const many = target === 'all' || target.path.endsWith('/');
        if (many) {
          const confirmed = await host.confirm({
            title: t.replaceAll,
            message: t.confirmReplace({
              occurrences: countMatches(targets),
              files: targets.length,
              replacement,
              limitHit: state.limitHit,
            }),
            action: replacement === '' ? t.delete : t.replace,
          });
          if (!confirmed) {
            return;
          }
        }

        const options = { replacement, isRegex: query.isRegex, preserveCase };
        // What the rewritten files still hold, to list once the replacement is over
        const relisted = new Map<string, Match[]>();
        const rewritten = new Set(targets.map(({ path }) => path));
        let quota =
          state.settings.maxResults -
          countMatches(files.filter(({ path }) => !rewritten.has(path)));
        let count = 0;
        let changed = 0;
        let skipped = 0;
        let failure: unknown;
        set({ replacing: true });
        try {
          for (const { path, matches } of targets) {
            const hidden = dismissed.get(path) ?? [];
            let hiddenAt: number[] = [];
            const plan = await host.rewrite(path, (content) => {
              // A search leaves binary files alone, and so does this when a file turned into one
              const plan = looksBinary(content)
                ? null
                : planReplacement(content, query, matches, options);
              if (plan) {
                hiddenAt = relocate(content, query, hidden).flatMap((match) =>
                  match ? [shiftOffset(plan.edits, match.start)] : [],
                );
              }
              return plan;
            });
            if (!plan) {
              skipped++;
              continue;
            }
            count += matches.length;
            changed++;
            // A search started meanwhile has its own list
            if (get().generation === generation) {
              const left = findMatches(plan.content, query, quota);
              quota -= left.length;
              const starts = new Set(hiddenAt);
              const stillHidden = left.filter(({ start }) => starts.has(start));
              if (stillHidden.length > 0) {
                dismissed.set(path, stillHidden);
              } else {
                dismissed.delete(path);
              }
              relisted.set(
                path,
                left.filter(({ start }) => !starts.has(start)),
              );
            }
          }
        } catch (error) {
          failure = error;
        }
        if (get().generation === generation) {
          const listed = get().files.flatMap((file) => {
            const matches = relisted.get(file.path);
            return !matches ? [file] : matches.length > 0 ? [{ path: file.path, matches }] : [];
          });
          set({ files: listed, selected: keepSelection(listed, get().selected) });
        }
        set({ replacing: false });

        // A row that goes away says enough about a replacement that worked
        if (many || skipped > 0 || failure !== undefined) {
          host.notify(
            t.replaced({
              occurrences: count,
              files: changed,
              skipped,
              error:
                failure === undefined
                  ? null
                  : failure instanceof Error
                    ? failure.message
                    : t.unknown,
            }),
          );
        }
        get().refresh();
      },

      requestFocus: () => set(({ focusRequest }) => ({ focusRequest: focusRequest + 1 })),
    };
  });
};
