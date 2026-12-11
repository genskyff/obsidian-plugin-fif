/** Runs Git in the folder of the vault, and resolves with what it prints */
export type Git = (args: string[]) => Promise<string>;

/**
 * Reads the output of `git status --porcelain=v1 -z` into the paths of the changed files that
 * are inside `prefix`, the folder of the vault within the repository, relative to that folder.
 */
export const parseStatus = (status: string, prefix: string) => {
  const paths: string[] = [];
  const entries = status.split('\0');

  for (let i = 0; i < entries.length; i++) {
    // Two letters for the state of the file, a space, and its path
    const entry = entries[i]!;
    const path = entry.slice(3);
    // A renamed or copied file is followed by the path it had before
    if (/[RC]/.test(entry.slice(0, 2))) {
      i++;
    }
    if (path !== '' && path.startsWith(prefix)) {
      paths.push(path.slice(prefix.length));
    }
  }
  return paths;
};

/** The files of the vault with changes that are not committed, untracked files included */
export const listChangedFiles = async (git: Git) => {
  const [prefix, status] = await Promise.all([
    git(['rev-parse', '--show-prefix']),
    // A status in the background takes no lock that would get in the way of the user's own
    // commands, and starts no file system monitor that the repository may have configured
    git([
      '--no-optional-locks',
      '-c',
      'core.fsmonitor=false',
      'status',
      '--porcelain=v1',
      '-z',
      '--untracked-files=all',
    ]),
  ]);
  return parseStatus(status, prefix.replace(/\n$/, ''));
};
