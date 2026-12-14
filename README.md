# Find in Files

Search and replace across every file of your [Obsidian](https://obsidian.md) vault from a sidebar,
the way the search view of VS Code works.

The search reads the files themselves instead of an index of words, so it finds exactly what you
type: parts of words, punctuation, phrases across lines, and Japanese or Chinese text.

## Features

- Results by file or as a tree of folders, updated as you type and as your notes change
- Match case, match whole word and regular expressions
- Files to include and to exclude as glob patterns, with `.gitignore` and `.ignore` respected
- Search only in the open files, or only in the files with uncommitted changes
- Replace with a preview, capture groups (`$1`, `$<name>`) and preserve case
- Every text file up to 10 MB is searched, [hidden files](#hidden-files) included
- In English, 简体中文, 繁體中文 or 日本語, after the language of Obsidian

## Usage

Open the view from the ribbon, or with the **Open search** command, which takes the text selected
on a line. In the mobile app, the view is in the list of views of the left sidebar. The other
commands are **Open search and replace**, **Go to next result** and **Go to previous result**; no
command has a hotkey by default. **Find in folder**, in the menu of a folder, searches only inside
it.

- `Enter` searches at once, `Shift+Enter` adds a line, `↑` and `↓` bring back earlier searches
- Case is ignored until the search text contains a capital letter
- Regular expressions use the JavaScript syntax, and match line by line unless they contain `\n`
- Click a result to show it, double-click to also move the cursor there, `Ctrl`/`Cmd`-click to open
  it in a new tab
- `Delete` dismisses a result, so that a replacement leaves it alone

### Files to include and exclude

Patterns are separated by commas and ignore case.

| Pattern         | Matches                                                    |
| --------------- | ---------------------------------------------------------- |
| `daily`         | Any file or folder named `daily`, and everything inside it |
| `*.canvas`      | Files of that name in any folder                           |
| `./notes/daily` | Only that path, counted from the root of the vault         |
| `notes/**/*.md` | `**` stands for any number of folders                      |
| `{a,b}`, `[ab]` | Alternatives and character classes                         |

Two buttons in the files to include field narrow a search further: **Search only in open files**,
and **Search only in changed files**, which goes by what Git reports as changed and not committed,
untracked files included. The second is only there in the desktop app, with Git installed and the
vault in a Git repository.

### Exclude settings and ignore files

**Use exclude settings and ignore files**, the gear in the files to exclude field, is on by
default. A search then leaves out:

- The patterns of the **Excluded files** setting. A pattern that starts with `!` is an exception,
  as in `archive, !archive/pinned`: what it matches is searched whatever else leaves it out, even
  the files to exclude of a search, but it still has to match the files to include
- `.DS_Store`, `Thumbs.db`, and the folders `.git`, `.svn`, `.hg`, `.jj`, `.trash` and Obsidian's
  configuration folder. These folders only open to an exception that names them: `!.git/hooks`
- What `.gitignore`, `.ignore` and `.git/info/exclude` at the root of the vault name; ignore files
  in other folders are not read. A pattern to include overrides them for what it matches: `*.log`
  finds ignored log files, and `./build/out`, but not `out`, reaches into an ignored `build` folder
- With **Follow Obsidian's file settings** on, what Obsidian's own search leaves out: hidden files,
  its excluded files and the file types it does not show

As in VS Code, a pattern to exclude wins over a pattern to include. With the gear off, a search
only goes by its two fields, and also looks into folders such as `.git`.

### Hidden files

Obsidian keeps the files and folders whose name starts with a dot out of the vault. The plugin
searches them all the same, but Obsidian cannot show them: a click on a result opens the file in
its default application, while the next and previous result commands only select the result. After
such a file changes, search again or click **Refresh** to update its results.

### Replacing

The arrow next to the search field shows the replace field. Once it has a text, each result shows
what it turns into, and every row has a button that replaces its matches.

- A note open in an editor is changed through it, so undo brings it back. Any other file, hidden
  ones included, is rewritten on disk, with no undo
- A file that changed since the search in a way that moved a match or changed its line is skipped
- **Replace all** asks first, and so does replacing the results of a folder

## Settings

| Setting                         | What it does                                                                            |
| ------------------------------- | --------------------------------------------------------------------------------------- |
| Search on Enter only            | Search when you press `Enter`, not as you type                                          |
| Always ignore case              | Ignore case even when the search text has capital letters; **Match case** still applies |
| Hide line numbers               | Hide the line number of each result                                                     |
| Follow Obsidian's file settings | Also leave out what Obsidian's own search leaves out, such as hidden files              |
| Excluded files                  | Patterns left out of every search, with `!` in front of the exceptions                  |
| Maximum results                 | Stop a search once it has this many results (5,000 by default)                          |

## Network use and file access

The plugin makes no network requests. In the desktop app, it runs the `git` program installed on
your computer, and brings none of its own. When the view opens and when you click **Refresh**,
`git rev-parse` tells whether the vault is in a Git repository; on macOS, `xcode-select -p` first
tells whether Git is installed. **Search only in changed files** runs `git status`. When the vault
is inside a larger repository, Git reads that repository, which is outside the vault.

The search reads the [hidden files](#hidden-files) of the vault folder, and a replacement can
write to them.

## Installation

Until the plugin is listed in the community directory, download `main.js`, `manifest.json` and
`styles.css` from the latest release into `<vault>/.obsidian/plugins/find-in-files/`, then enable
**Find in Files** under **Settings → Community plugins**.

## Development

The toolchain comes from [mise](https://mise.jdx.dev): `mise install` provides Node.js and pnpm.

```sh
pnpm install
pnpm dev     # rebuild into dist/ on every change
pnpm build   # type check and build for release
pnpm test
pnpm check   # lint and formatting
```

To try the plugin, link `dist` into a vault as `.obsidian/plugins/find-in-files`. To release a
version, set it in `manifest.json`, `package.json` and `versions.json`, and push a tag of that
version: a workflow drafts the GitHub release.

## License

[AGPL-3.0](LICENSE)
