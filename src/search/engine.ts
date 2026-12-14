import { comparePaths, type FileInfo, isSearchable, looksBinary } from './files';
import { findMatches, type Match } from './matcher';
import type { CompiledQuery } from './query';
import type { Scope } from './scope';

export interface FileMatches {
  path: string;
  matches: Match[];
}

export interface SearchRequest {
  query: CompiledQuery;
  scope: Scope;
  /** The search stops once it has this many matches */
  maxResults: number;
}

export interface SearchSource {
  /** The files of the vault, with the hidden ones of the folders that `walks` lets through */
  listFiles: (walks: Scope['walks']) => Promise<FileInfo[]>;
  read: (path: string) => Promise<string>;
}

// How long to scan before handing the thread back, so that the app stays responsive
const SLICE_MS = 12;

const nextTask = () => new Promise<void>((resolve) => window.setTimeout(resolve, 0));

const ABORTED = { limitHit: false, unread: 0 };

/**
 * Searches the files of `source` in path order and reports the files with matches in batches.
 * Resolves with `limitHit` set when the search stopped at `maxResults`, and with the number of
 * files that it could not read.
 * After `signal` is aborted nothing more is reported.
 */
export const searchFiles = async (
  source: SearchSource,
  { query, scope, maxResults }: SearchRequest,
  signal: AbortSignal,
  onResults: (batch: FileMatches[]) => void,
) => {
  const listed = await source.listFiles(scope.walks);
  if (signal.aborted) {
    return ABORTED;
  }
  const files = listed
    .filter((file) => isSearchable(file) && scope.covers(file.path))
    .sort((a, b) => comparePaths(a.path, b.path));

  let remaining = maxResults;
  let unread = 0;
  let batch: FileMatches[] = [];
  let sliceStart = performance.now();

  const flush = () => {
    if (batch.length > 0) {
      onResults(batch);
      batch = [];
    }
  };

  for (const { path } of files) {
    let content: string | null = null;
    try {
      content = await source.read(path);
    } catch {
      // The file was deleted or became unreadable after it was listed
      unread++;
    }
    if (signal.aborted) {
      return ABORTED;
    }

    if (content !== null && !looksBinary(content)) {
      const matches = findMatches(content, query, remaining);
      if (matches.length > 0) {
        batch.push({ path, matches });
        remaining -= matches.length;
        if (remaining === 0) {
          break;
        }
      }
    }

    if (performance.now() - sliceStart > SLICE_MS) {
      flush();
      await nextTask();
      if (signal.aborted) {
        return ABORTED;
      }
      sliceStart = performance.now();
    }
  }

  flush();
  return { limitHit: remaining === 0, unread };
};
