const plural = (count: number, noun: string) =>
  `${count.toLocaleString()} ${noun}${count === 1 ? '' : 's'}`;

const unreadNote = (unread: number) =>
  unread > 0 ? ` ${plural(unread, 'file')} could not be read.` : '';

const en = {
  title: 'Find in files',
  openSearch: 'Open search',
  openReplace: 'Open search and replace',
  nextResult: 'Go to next result',
  previousResult: 'Go to previous result',
  findInFolder: 'Find in folder',

  refresh: 'Refresh',
  clearResults: 'Clear search results',
  viewAsList: 'View as list',
  viewAsTree: 'View as tree',
  expandAll: 'Expand all',
  collapseAll: 'Collapse all',

  search: 'Search',
  replace: 'Replace',
  /** The placeholder of a field whose earlier values the arrow keys go through */
  withHistory: (label: string) => `${label} (⇅ for history)`,
  matchCase: 'Match case',
  wholeWord: 'Match whole word',
  useRegex: 'Use regular expression',
  preserveCase: 'Preserve case',
  replaceAll: 'Replace all',
  toggleReplace: 'Toggle replace',
  toggleDetails: 'Toggle search details',
  include: 'Files to include',
  exclude: 'Files to exclude',
  patterns: 'e.g. *.md, a/**/*.txt',
  onlyChanged: 'Search only in changed files',
  onlyOpen: 'Search only in open files',
  useExcludeRules: 'Use exclude settings and ignore files',

  results: 'Search results',
  dismiss: 'Dismiss',
  searching: 'Searching…',
  replacing: 'Replacing…',
  found: ({
    matches,
    files,
    limitHit,
    unread,
  }: {
    matches: number;
    files: number;
    limitHit: boolean;
    unread: number;
  }) => {
    const counts = `${plural(matches, 'result')} in ${plural(files, 'file')}`;
    const note = unreadNote(unread);
    return limitHit
      ? `The first ${counts}. Narrow your search to see the rest.${note}`
      : `${counts}${note && `.${note}`}`;
  },
  /** Names the toggles that narrowed the search */
  notFound: ({
    onlyOpen,
    onlyChanged,
    unread,
  }: {
    onlyOpen: boolean;
    onlyChanged: boolean;
    unread: number;
  }) => {
    const scope = [onlyOpen && 'open', onlyChanged && 'changed'].filter(Boolean).join(' and ');
    const note = unreadNote(unread);
    return `No results found${scope && ` in the ${scope} files`}${note && `.${note}`}`;
  },

  /** `replacement` is empty when the occurrences are to be deleted */
  confirmReplace: ({
    occurrences,
    files,
    replacement,
    limitHit,
  }: {
    occurrences: number;
    files: number;
    replacement: string;
    limitHit: boolean;
  }) => {
    const scope = `${plural(occurrences, 'occurrence')} across ${plural(files, 'file')}`;
    return [
      replacement === '' ? `Delete ${scope}?` : `Replace ${scope} with "${replacement}"?`,
      'Only the files that are open in an editor can be restored with undo.',
      ...(limitHit ? ['The search stopped at its limit, so more occurrences may remain.'] : []),
    ].join(' ');
  },
  cancel: 'Cancel',
  /** `error` is what stopped the replacement, if anything did */
  replaced: ({
    occurrences,
    files,
    skipped,
    error,
  }: {
    occurrences: number;
    files: number;
    skipped: number;
    error: string | null;
  }) =>
    [
      ...(occurrences > 0
        ? [`Replaced ${plural(occurrences, 'occurrence')} in ${plural(files, 'file')}.`]
        : []),
      ...(skipped > 0 ? [`Skipped ${plural(skipped, 'file')} that changed since the search.`] : []),
      ...(error === null ? [] : [`Stopped at an error: ${error}`]),
    ].join(' '),

  invalidRegex: (reason: string) => `Invalid regular expression: ${reason}`,
  unknownScope: (reason: string) => `Cannot tell which files to search: ${reason}`,
  noRepository: 'Git is not installed, or the vault is not in a Git repository.',
  /** Stands in for the reason of an error that gives none */
  unknown: 'Unknown error',
  cannotOpenHidden: 'This version of Obsidian cannot open hidden files.',

  settings: {
    searchOnEnter: {
      name: 'Search on Enter only',
      desc: 'Search when you press Enter, not as you type.',
    },
    alwaysIgnoreCase: {
      name: 'Always ignore case',
      desc: 'Ignore case even when the search text has capital letters.',
    },
    hideLineNumbers: {
      name: 'Hide line numbers',
      desc: 'Hide the line number of each result.',
    },
    followObsidian: {
      name: "Follow Obsidian's file settings",
      desc: "Also leave out what Obsidian's search leaves out, such as hidden files.",
    },
    exclude: {
      name: 'Excluded files',
      desc: 'Patterns to leave out of every search, separated by commas. Start one with ! for an exception.',
      placeholder: 'e.g. *.log, !a.log',
    },
    maxResults: {
      name: 'Maximum results',
      desc: 'Stop a search once it has this many results.',
      invalid: 'Enter a whole number above zero.',
    },
  },
};

export type Strings = typeof en;

export default en;
