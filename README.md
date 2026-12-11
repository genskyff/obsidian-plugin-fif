# Find in Files

Search and replace across every file of your [Obsidian](https://obsidian.md) vault from a sidebar,
the way the search view of VS Code works.

The search reads the files themselves instead of an index of words, so it finds exactly the text
you type: part of a word, punctuation, a phrase across lines, and text in languages written
without spaces, such as Japanese and Chinese.

## Features

- Results grouped by file, or as a tree of folders, with the match highlighted in its line,
  updated as you type and as your notes change
- Match case, match whole word and regular expressions
- Files to include and files to exclude, as glob patterns
- Search only in the open files, or only in the files with uncommitted changes
- The `.gitignore` and `.ignore` files at the root of the vault are respected
- Replace one match, the matches of a file or folder, or all of them, with a preview of every
  replacement
- Capture groups (`$1`, `$<name>`) and preserve case in replacements
- Dismiss the results you want to leave alone before you replace the rest
- Every text file of the vault is searched, not only Markdown notes, and so are the
  [hidden files](#hidden-files) that Obsidian keeps out of its own search

## Usage

Open the view from its icon in the ribbon, or with the **Open search** command, which takes the
text selected in the editor as the search text. No hotkey is assigned by default: bind one to the
command under **Settings → Hotkeys**. The mobile app has no such icon: there, the view is in the
list of views of the left sidebar.

| Command                 | What it does                                       |
| ----------------------- | -------------------------------------------------- |
| Open search             | Shows the view and puts the cursor in its field    |
| Open search and replace | The same, with the replace field shown             |
| Go to next result       | Opens the next match of the list in the editor     |
| Go to previous result   | Opens the previous match of the list in the editor |

Right-click a folder in the file explorer and choose **Find in folder** to search only inside it.

### In the search field

- `Enter` searches at once, `Shift+Enter` adds a line to search for text across lines
- The search ignores case until the search text contains a capital letter: `todo` also finds
  `TODO`, `Todo` only finds `Todo`
- `↑` and `↓` go through the earlier searches

### In the result list

- Click a result to show it in the editor, double-click to also move the cursor there
- In the mobile app, a tap opens the result and closes the sidebar
- `Ctrl`/`Cmd`-click or middle-click opens it in a new tab
- `↑` `↓` `←` `→` move through the list, `Enter` opens a result, `Delete` dismisses it
- **View as tree** in the toolbar lists the results under their folders. A folder that holds
  nothing but another folder shares its row: `tasks/archive`
- **Collapse all** first hides the matches of every file, and the folders the next time

### Files to include and exclude

Patterns are separated by commas and ignore case.

| Pattern         | Matches                                                    |
| --------------- | ---------------------------------------------------------- |
| `daily`         | Any file or folder named `daily`, and everything inside it |
| `*.canvas`      | Files of that name in any folder                           |
| `./notes/daily` | Only that path, counted from the root of the vault         |
| `notes/**/*.md` | `**` stands for any number of folders                      |
| `{a,b}`, `[ab]` | Alternatives and character classes                         |

The buttons in the two fields narrow a search further:

- **Search only in open files** searches the notes in the tabs of the main area and of the other
  windows
- **Search only in changed files** searches the files that Git reports as changed and not
  committed, untracked files included. The button is only there in the desktop app, when Git is
  installed and the vault is in a Git repository. The plugin checks that when the view opens,
  and again whenever you click **Refresh**
- **Use exclude settings and ignore files**, which is on by default, makes the search go by the
  rules below. Turned off, a search only goes by its two fields, and also looks into folders
  such as `.git`

### Exclude settings and ignore files

As in VS Code, a search leaves out by default:

- What the **Excluded files** setting names
- The folders of version control (`.git`, `.svn`, `.hg`, `.jj`), the configuration folder and the
  `.trash` folder of Obsidian, and the `.DS_Store` and `Thumbs.db` files
- What the `.gitignore`, `.ignore` and `.git/info/exclude` files at the root of the vault name.
  Ignore files in other folders are not read
- With the **Follow Obsidian's file settings** setting turned on, what Obsidian's own search leaves
  out: hidden files, the files of its **Excluded files** setting and, unless **Detect all file
  extensions** is on, the files of a type that Obsidian cannot open

These rules and the two fields of a search combine the way they do in VS Code:

- A pattern to exclude wins over a pattern to include, whether it is in the field of the search or
  in the setting
- A pattern to include overrides the ignore files for what it matches: `*.log` finds the log files
  that `.gitignore` names, and `build` searches an ignored `build` folder. It does not reach into
  an ignored folder that it does not name: write `./build/out`, not `out`
- In the **Excluded files** setting, a pattern that starts with `!` is an exception:
  `archive, !archive/pinned` leaves out `archive`, but not `archive/pinned`. What an exception
  matches is searched whatever else leaves it out: the other patterns of the setting, the ignore
  files, the file settings of Obsidian, and even the files to exclude of a search. It still has to
  match the files to include
- The folders of version control, the configuration folder and the trash stay closed to an
  exception that does not name them: `!.git/hooks` opens that folder, `!*.sample` does not

### Hidden files

Obsidian keeps the files and folders whose name starts with a dot out of the vault. The plugin
searches them like the other files, with these differences:

- Obsidian cannot show a hidden file: a click on one of its results opens the file in its default
  application. The **Go to next result** and **Go to previous result** commands only select such
  a result
- Obsidian does not tell when a hidden file changes: search again, or click **Refresh**, to bring
  its results up to date
- A replacement rewrites a hidden file on disk, with no undo
- A link to a folder is only followed where Obsidian follows it: not when the link or the folder
  it is in is hidden

### Regular expressions

Expressions use the JavaScript syntax. As in VS Code, an expression is matched line by line unless
it names a line break itself (`\n`).

### Replacing

The replace field is below the search field; the arrow next to them hides it. Once it has a
text, each result shows what it turns into. Every row has a button that replaces its matches.

- A note that is open for editing is changed through its editor, so that undo brings it back.
  Any other file is rewritten on disk: there is no undo for it
- Before writing, a file is searched again. If it changed since the search in a way that moved or
  altered a match, the file is skipped, and you are told so
- **Replace all** replaces the results in the list, and asks first. So does replacing the
  results of a folder

## Settings

| Setting                         | What it does                                                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Search on Enter only            | A search starts when you press `Enter`, instead of while you are typing                                                     |
| Always ignore case              | A capital letter in the search text no longer makes the search match case                                                   |
| Hide line numbers               | Leave out the line number next to each result                                                                               |
| Excluded files                  | Patterns left out of every search, with `!` in front of the exceptions; a search can turn them off                          |
| Follow Obsidian's file settings | Also leave out what Obsidian's own search leaves out: hidden files, its excluded files, and the file types it does not show |
| Maximum results                 | A search stops once it has found this many results (5,000 by default)                                                       |

## Network use and file access

The plugin makes no network requests. In the desktop app, it runs the `git` program that is
installed on your computer, and brings none of its own:

- When the view opens, and when you click **Refresh**, `git rev-parse` tells whether the vault is
  in a Git repository. On macOS, `xcode-select -p` first tells whether Git is installed
- **Search only in changed files** runs `git status` to list the changed files

When the vault is a folder inside a larger repository, Git reads that repository, which is outside
the vault.

The search reads the [hidden files](#hidden-files) of the vault folder, and a replacement can
write to them.

## Installation

Until the plugin is listed in the community directory, install it by hand: download `main.js`,
`manifest.json` and `styles.css` from the latest release into `<vault>/.obsidian/plugins/fif/`,
then enable **Find in Files** under **Settings → Community plugins**.

## Development

The toolchain is managed with [mise](https://mise.jdx.dev): `mise install` provides Node.js and
pnpm.

```sh
pnpm install
pnpm dev     # rebuild into dist/ on every change
pnpm build   # type check and build for release
pnpm test
pnpm check   # lint and formatting
```

To try the plugin in a vault, link the build output into it and reload the plugin after each
build:

```sh
ln -s "$PWD/dist" /path/to/vault/.obsidian/plugins/fif
```

To release a version, set it in `manifest.json`, `package.json` and `versions.json`, and push a tag
of that version. A workflow then drafts a GitHub release with the three files Obsidian installs.

## License

[AGPL-3.0](LICENSE)
