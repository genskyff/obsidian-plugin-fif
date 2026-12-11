import { compileGlobs, expandBraces, isAnchored, splitPatterns } from './glob';

// What VS Code leaves out of a search by default, through its `files.exclude` setting
const VERSION_CONTROL_FOLDERS = ['.git', '.svn', '.hg', '.jj'];
const SYSTEM_FILES = ['.ds_store', 'thumbs.db'];

/** The exclude settings and the ignore files, which a search can turn off together */
export interface StandingRules {
  /** Glob patterns for what to leave out. A pattern that starts with `!` is an exception. */
  exclude: string;
  /** The folders that Obsidian keeps for itself: left out like those of version control */
  reservedFolders: string[];
  /** Whether an ignore file leaves out the path. The path of a folder ends with a slash. */
  isIgnored: (path: string) => boolean;
  /** Whether the search of Obsidian itself leaves out the file, when the search follows it */
  isExcludedByObsidian: ((path: string) => boolean) | null;
}

export interface ScopeRules {
  /** The "files to include" field of the search */
  include: string;
  /** The "files to exclude" field of the search */
  exclude: string;
  standing: StandingRules | null;
}

export interface Scope {
  /** Whether the search covers the file */
  covers: (path: string) => boolean;
  /** Whether the search can cover hidden files in the folder or below it */
  walks: (folder: string) => boolean;
}

const parentOf = (path: string) => path.slice(0, Math.max(path.lastIndexOf('/'), 0));

const hasPart = (path: string, names: ReadonlySet<string>) =>
  path
    .toLowerCase()
    .split('/')
    .some((part) => names.has(part));

/**
 * Decides which files a search covers, by the rules of the search of VS Code:
 * - a file has to match the patterns to include, when there are any;
 * - an exception of the exclude setting is then searched whatever else leaves it out. Only a
 *   reserved folder, such as `.git`, stays closed to an exception that does not name it;
 * - what the patterns to exclude match is left out, in the field of the search as in the settings;
 * - what an ignore file names is left out, unless a pattern to include matches it.
 */
export const compileScope = ({ include, exclude, standing }: ScopeRules): Scope => {
  const included = splitPatterns(include);
  const isIncluded = compileGlobs(...included);
  const isExcluded = compileGlobs(exclude) ?? (() => false);
  if (!standing) {
    return {
      covers: (path) => (isIncluded?.(path) ?? true) && !isExcluded(path),
      walks: (folder) => !isExcluded(folder),
    };
  }

  const patterns = splitPatterns(standing.exclude);
  const exceptions = patterns.flatMap((pattern) =>
    pattern.startsWith('!') ? splitPatterns(pattern.slice(1)) : [],
  );
  const matchesException = compileGlobs(...exceptions) ?? (() => false);
  const isSettingExcluded =
    compileGlobs(...patterns.filter((pattern) => !pattern.startsWith('!'))) ?? (() => false);

  const reserved = [...VERSION_CONTROL_FOLDERS, ...standing.reservedFolders].map((name) =>
    name.toLowerCase(),
  );
  const named = new Set(
    exceptions.flatMap(expandBraces).flatMap((pattern) => pattern.toLowerCase().split('/')),
  );
  const closed = new Set(reserved.filter((name) => !named.has(name)));
  const builtIn = new Set([...reserved, ...SYSTEM_FILES]);

  const isExcepted = (path: string) => matchesException(path) && !hasPart(path, closed);
  const isLeftOut = (path: string) =>
    isExcluded(path) || isSettingExcluded(path) || hasPart(path, builtIn);

  // ripgrep takes a pattern to include as an override of the ignore files, for the files and the
  // folders that the pattern matches. A folder on the way to a file that no pattern matches is
  // still closed by an ignore file. A pattern anchored to the root names every folder on its way.
  const isAnchoredIncluded = compileGlobs(...included.filter(isAnchored));
  const isIgnored = (path: string) => {
    if (!isIncluded) {
      return standing.isIgnored(path);
    }
    if (isAnchoredIncluded?.(path)) {
      return false;
    }
    let folder = parentOf(path);
    while (folder !== '' && isIncluded(folder)) {
      folder = parentOf(folder);
    }
    return folder !== '' && standing.isIgnored(`${folder}/`);
  };

  return {
    covers: (path) =>
      (isIncluded?.(path) ?? true) &&
      (isExcepted(path) ||
        !(isLeftOut(path) || (standing.isExcludedByObsidian?.(path) ?? false) || isIgnored(path))),

    walks: (folder) =>
      !hasPart(folder, closed) &&
      (exceptions.length > 0 ||
        // Obsidian has no hidden file in its search
        !(
          standing.isExcludedByObsidian !== null ||
          isLeftOut(folder) ||
          (!isIncluded && folder !== '' && standing.isIgnored(`${folder}/`))
        )),
  };
};
