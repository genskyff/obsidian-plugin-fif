import {
  type App,
  ButtonComponent,
  debounce,
  type Editor,
  type EditorRange,
  FileSystemAdapter,
  ItemView,
  MarkdownView,
  type MetadataCache,
  Modal,
  Notice,
  Platform,
  TextFileView,
  type TFile,
  type ViewStateResult,
  type WorkspaceLeaf,
} from 'obsidian';
import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import SearchPanel from '@/components/SearchPanel';
import { t } from '@/i18n';
import { extensionOf, type FileInfo, isHidden } from '@/search/files';
import { listChangedFiles } from '@/search/git';
import { compileIgnoreFiles } from '@/search/ignore';
import { type Match, positionAt } from '@/search/matcher';
import type { ReplacementPlan } from '@/search/replace';
import type { Settings } from '@/settings';
import { SearchStoreContext } from '@/stores/context';
import {
  createSearchStore,
  DEFAULT_OPTIONS,
  type OpenOptions,
  type Question,
  type SearchOptions,
  type SearchStore,
} from '@/stores/search';
import { pickKnown } from '@/utils/stored';

export const VIEW_TYPE = 'fif-search';

const HISTORY_KEY = 'fif-history';

// The ignore files that Git and ripgrep read at the root of a folder, the one that wins last
const IGNORE_FILES = ['.git/info/exclude', '.gitignore', '.ignore'];

const OPTION_KEYS = Object.keys(DEFAULT_OPTIONS) as (keyof SearchOptions)[];

// The searches that follow one another while the user types share one look at the folders
const LISTING_AGE = 2000;

// The sections that Live Preview draws in place of their text
const DRAWN_SECTIONS = new Set(['table', 'callout', 'math', 'html']);

// The class of the marks of the find of Obsidian itself: around one, Live Preview shows the text
const FIND_MARK = 'obsidian-search-match-highlight';

/** The hidden files and folders that a folder holds */
interface HiddenEntries {
  files: FileInfo[];
  folders: string[];
}

/** Obsidian opens a file that it cannot show with this method, which is not part of the public API */
interface DefaultAppOpener {
  openWithDefaultApp?: (path: string) => void;
}

/**
 * What the search of Obsidian itself goes by to leave files out. These methods are not part of the
 * public API: a version of Obsidian without them leaves no file out.
 */
interface CoreSearchRules {
  /** Whether the excluded files of the app settings name the path */
  isUserIgnored?: (path: string) => boolean;
  /** Whether Obsidian shows files of this type: one it can open, or any once it detects them all */
  isSupportedFile?: (file: TFile) => boolean;
}

/**
 * The find of Obsidian itself marks its matches with this method, which is not part of the public
 * API: a version of Obsidian without it leaves a match unmarked where Live Preview hides the text.
 */
interface MatchHighlighter {
  addHighlights?: (ranges: EditorRange[], cls: string, replace: boolean, unfold: boolean) => void;
}

export class SearchView extends ItemView {
  private readonly store: SearchStore;
  private root: Root | null = null;
  /** The vault changed while the view was hidden */
  private stale = false;
  /** The hidden entries of the folders looked at lately, by path */
  private readonly listings = new Map<string, Promise<HiddenEntries>>();
  /** When the oldest of `listings` was made */
  private listedAt = 0;
  /** The editors that hold the mark of an opened result */
  private readonly revealed = new WeakSet<Editor>();

  constructor(leaf: WorkspaceLeaf, settings: Settings) {
    super(leaf);

    const { vault } = this.app;
    const coreRules = this.app.metadataCache as MetadataCache & CoreSearchRules;
    const history: unknown = this.app.loadLocalStorage(HISTORY_KEY);
    this.store = createSearchStore(
      {
        listFiles: async (walks) => [
          ...vault
            .getFiles()
            .map(({ path, extension, stat }) => ({ path, extension, size: stat.size })),
          ...(await this.listHiddenFiles(walks)),
        ],
        forgetFiles: () => {
          this.listedAt = 0;
        },
        read: (path) => {
          const file = vault.getFileByPath(path);
          return file ? vault.cachedRead(file) : vault.adapter.read(path);
        },
        openFiles: () => this.openFiles(),
        findRepository: () => this.findRepository(),
        changedFiles: () => this.changedFiles(),
        loadIgnoreRules: async () =>
          compileIgnoreFiles(
            await Promise.all(
              IGNORE_FILES.map(async (path) =>
                (await vault.adapter.exists(path)) ? vault.adapter.read(path) : '',
              ),
            ),
          ),
        isExcludedByObsidian: (path) => {
          const file = vault.getFileByPath(path);
          return (
            // A hidden file is not part of the vault
            file === null ||
            coreRules.isUserIgnored?.(path) === true ||
            coreRules.isSupportedFile?.(file) === false
          );
        },
        reservedFolders: [vault.configDir, '.trash'],
        open: (path, match, options) => void this.openMatch(path, match, options),
        rewrite: (path, plan) => this.rewrite(path, plan),
        confirm: (question) => this.confirm(question),
        notify: (message) => {
          new Notice(message);
        },
      },
      settings,
      Array.isArray(history) ? history.filter((entry) => typeof entry === 'string') : [],
    );
  }

  override getViewType() {
    return VIEW_TYPE;
  }

  override getDisplayText() {
    return t.title;
  }

  override getIcon() {
    return 'text-search';
  }

  override getState() {
    return pickKnown(DEFAULT_OPTIONS, this.store.getState());
  }

  override async setState(state: unknown, result: ViewStateResult) {
    const { setOptions, search } = this.store.getState();
    setOptions(pickKnown(DEFAULT_OPTIONS, state));
    search('now');
    await super.setState(state, result);
  }

  override async onOpen() {
    this.contentEl.addClass('fif-view');
    this.root = createRoot(this.contentEl);
    this.root.render(
      <StrictMode>
        <SearchStoreContext value={this.store}>
          <SearchPanel />
        </SearchStoreContext>
      </StrictMode>,
    );

    // Remember the options of the view with the workspace layout
    this.register(
      this.store.subscribe((state, previous) => {
        if (OPTION_KEYS.some((key) => state[key] !== previous[key])) {
          this.app.workspace.requestSaveLayout();
        }
        if (state.history !== previous.history) {
          this.app.saveLocalStorage(HISTORY_KEY, state.history);
        }
      }),
    );

    const onVaultChange = debounce(() => this.refresh(), 500, true);
    const { vault } = this.app;
    this.registerEvent(vault.on('create', onVaultChange));
    this.registerEvent(vault.on('modify', onVaultChange));
    this.registerEvent(vault.on('delete', onVaultChange));
    this.registerEvent(vault.on('rename', onVaultChange));
  }

  override async onClose() {
    this.store.getState().clear();
    this.root?.unmount();
    this.root = null;
  }

  override onResize() {
    if (this.stale) {
      this.refresh();
    }
  }

  applySettings(settings: Settings) {
    this.store.getState().setSettings(settings);
  }

  /** Puts the keyboard focus in the search field, after changing the given options */
  focusSearch(options: Partial<SearchOptions>) {
    const { setOptions, search, requestFocus } = this.store.getState();
    setOptions(options);
    // Only showing the replace field leaves the results as they are
    if ('pattern' in options || 'include' in options) {
      search('now');
    }
    requestFocus();
  }

  hasResults() {
    return this.store.getState().files.length > 0;
  }

  /** Opens the next or the previous match of the list */
  step(delta: 1 | -1) {
    this.store.getState().step(delta);
  }

  private refresh() {
    // Searching for a hidden view is wasted work; catch up once it is shown again
    this.stale = !this.contentEl.isShown();
    if (!this.stale) {
      this.store.getState().refresh();
    }
  }

  /** The files in the tabs of the main area and of the other windows */
  private openFiles() {
    const { workspace } = this.app;
    const paths: string[] = [];
    workspace.iterateAllLeaves((leaf) => {
      // The sidebars hold panes that name the file they follow, such as the outline. A tab in the
      // background is not loaded yet, and only has its file in its state.
      const root = leaf.getRoot();
      const path = leaf.getViewState().state?.['file'];
      if (
        root !== workspace.leftSplit &&
        root !== workspace.rightSplit &&
        typeof path === 'string'
      ) {
        paths.push(path);
      }
    });
    return paths;
  }

  /** Runs a program in the folder of the vault, and resolves with what it prints */
  private async run(program: string, args: string[]) {
    const { adapter } = this.app.vault;
    // Not `isDesktopApp`: that one stays set while the desktop app emulates mobile, where Obsidian
    // gives plugins no Node.js
    if (!Platform.isDesktop || !(adapter instanceof FileSystemAdapter)) {
      throw new Error('Programs only run in the desktop app.');
    }
    const { execFile } = await import('node:child_process');
    const cwd = adapter.getBasePath();

    return new Promise<string>((resolve, reject) => {
      execFile(
        program,
        args,
        { cwd, maxBuffer: Infinity, windowsHide: true },
        (error, stdout, stderr) => {
          if (error) {
            reject(new Error(stderr.trim() || error.message));
          } else {
            resolve(stdout);
          }
        },
      );
    });
  }

  private async findRepository() {
    try {
      // Until its developer tools are installed, macOS has a `git` that only offers to install
      // them, in a dialog
      if (Platform.isMacOS) {
        await this.run('xcode-select', ['-p']);
      }
      await this.run('git', ['rev-parse', '--show-prefix']);
      return true;
    } catch {
      return false;
    }
  }

  /** Asks Git for the files with changes that are not committed */
  private changedFiles() {
    return listChangedFiles((args) => this.run('git', args));
  }

  /**
   * The files that Obsidian keeps out of the vault because a part of their path starts with a dot,
   * in the folders that `walks` lets through
   */
  private async listHiddenFiles(walks: (folder: string) => boolean) {
    if (Date.now() - this.listedAt > LISTING_AGE) {
      this.listings.clear();
      this.listedAt = Date.now();
    }
    const found: FileInfo[] = [];

    const walk = async (folder: string): Promise<void> => {
      if (!walks(folder)) {
        return;
      }
      let entries = this.listings.get(folder);
      if (!entries) {
        entries = this.readHiddenEntries(folder);
        this.listings.set(folder, entries);
      }
      const { files, folders } = await entries;
      found.push(...files);
      await Promise.all(folders.map(walk));
    };

    const folders = this.app.vault.getAllFolders(true);
    await Promise.all(folders.map((folder) => walk(folder.isRoot() ? '' : folder.path)));
    return found;
  }

  /**
   * The hidden entries of a folder, or all of its entries when the folder itself is hidden. A
   * folder that is gone or cannot be read has none.
   */
  private async readHiddenEntries(folder: string): Promise<HiddenEntries> {
    const { adapter } = this.app.vault;
    const all = isHidden(folder);
    const isWanted = (name: string) => all || name.startsWith('.');
    const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
    const entries: HiddenEntries = { files: [], folders: [] };

    if (Platform.isDesktop && adapter instanceof FileSystemAdapter) {
      // The adapter looks at every entry of a folder, one after another: far too slow for all the
      // folders of a vault, most of which hold nothing hidden
      const { readdir, stat } = await import('node:fs/promises');
      const listed = await readdir(adapter.getFullPath(folder), { withFileTypes: true }).catch(
        () => [],
      );
      await Promise.all(
        listed
          .filter((entry) => isWanted(entry.name))
          .map(async (entry) => {
            const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
            if (entry.isDirectory()) {
              entries.folders.push(path);
              return;
            }
            // A link to a file counts as that file. One to a folder is left alone: it can lead
            // back to a folder that it is in.
            const stats = await stat(adapter.getFullPath(path)).catch(() => null);
            if (stats?.isFile()) {
              entries.files.push({ path, extension: extensionOf(path), size: stats.size });
            }
          }),
      );
      return entries;
    }

    const listed = await adapter.list(folder).catch(() => null);
    if (listed) {
      entries.folders = listed.folders.filter((path) => isWanted(nameOf(path)));
      entries.files = await Promise.all(
        listed.files
          .filter((path) => isWanted(nameOf(path)))
          .map(async (path) => ({
            path,
            extension: extensionOf(path),
            // Without a size the file is read, which tells whether it is still there
            size: (await adapter.stat(path).catch(() => null))?.size ?? 0,
          })),
      );
    }
    return entries;
  }

  private async openMatch(path: string, match: Match | null, { focus, newTab }: OpenOptions) {
    const { vault, workspace } = this.app;
    const file = vault.getFileByPath(path);
    if (!file) {
      if (isHidden(path)) {
        // Obsidian has no view for a file outside the vault: hand it over the way Obsidian does
        // with the files that it cannot show
        const app = this.app as App & DefaultAppOpener;
        if (app.openWithDefaultApp) {
          app.openWithDefaultApp(path);
        } else {
          new Notice(t.cannotOpenHidden);
        }
      }
      return;
    }

    let eState: Record<string, unknown> | undefined;
    // Where an editor has the match; none for a match that is no longer where it was found
    let found: EditorRange | undefined;
    if (match) {
      const content = await vault.cachedRead(file);
      // The offsets of a match only hold for the content they were found in
      if (content.slice(match.start, match.end) === match.text) {
        eState = { match: { content, matches: [[match.start, match.end]] } };
        const at = (offset: number) => {
          const { line, col } = positionAt(content, offset);
          return { line, ch: col };
        };
        found = { from: at(match.start), to: at(match.end) };
      } else {
        eState = { line: match.line };
      }
    }

    const leaf = newTab ? workspace.getLeaf('tab') : (this.findLeaf(path) ?? workspace.getLeaf());
    await leaf.openFile(file, { active: focus, ...(eState && { eState }) });
    if (!focus) {
      // Bring the tab to the front, but leave the keyboard focus in the result list
      await workspace.revealLeaf(leaf);
    }

    const { view } = leaf;
    if (
      !match ||
      // A file that Obsidian has no view for goes to its application, and the tab keeps its note
      !(view instanceof MarkdownView) ||
      view.file !== file ||
      // Only Live Preview draws something in place of the text
      view.getMode() !== 'source' ||
      view.getState().source
    ) {
      return;
    }

    const editor = view.editor as Editor & MatchHighlighter;
    // Where Obsidian put its mark: on the match, or on the line of one that is no longer there
    const range = found ?? {
      from: { line: match.line, ch: 0 },
      to: { line: match.line, ch: editor.getLine(match.line).length },
    };
    const isDrawn = this.app.metadataCache
      .getFileCache(file)
      ?.sections?.some(
        ({ type, position }) =>
          DRAWN_SECTIONS.has(type) &&
          position.start.line <= range.to.line &&
          range.from.line <= position.end.line,
      );
    if (isDrawn) {
      // The mark of Obsidian goes with the text, and a mark of its find brings the text back
      editor.addHighlights?.([range], FIND_MARK, true, true);
      this.revealed.add(editor);
    } else if (this.revealed.delete(editor)) {
      // The mark of the result opened before, which Obsidian only takes away on a click in the note
      editor.addHighlights?.([], FIND_MARK, true, true);
    } else {
      return;
    }
    // The text is not as high as what is drawn in its place. Obsidian scrolls to a match from its
    // end to its start, which keeps the start of one too long to show in sight.
    editor.scrollIntoView({ from: range.to, to: range.from }, true);
  }

  private async rewrite(path: string, plan: (content: string) => ReplacementPlan | null) {
    const { vault, workspace } = this.app;
    const file = vault.getFileByPath(path);
    if (!file) {
      let planned = null as ReplacementPlan | null;
      if (isHidden(path) && (await vault.adapter.exists(path))) {
        await vault.adapter.process(path, (content) => {
          planned = plan(content);
          return planned?.content ?? content;
        });
      }
      return planned;
    }

    const views: TextFileView[] = [];
    workspace.iterateAllLeaves(({ view }) => {
      if (view instanceof TextFileView && view.file === file) {
        views.push(view);
      }
    });

    // An editor can undo what goes through it, and it may hold changes that are not saved yet:
    // most likely the one that was last worked in
    const editing = [workspace.getMostRecentLeaf()?.view, ...views].find(
      (view): view is MarkdownView =>
        view instanceof MarkdownView && view.file === file && view.getMode() === 'source',
    );
    if (editing) {
      const { editor } = editing;
      const planned = plan(editor.getValue());
      if (planned) {
        editor.transaction({
          changes: planned.edits.map(({ start, end, text }) => ({
            from: editor.offsetToPos(start),
            to: editor.offsetToPos(end),
            text,
          })),
        });
        await editing.save();
      }
      return planned;
    }

    // Other views first write what they have pending, or they would merge it into the new content
    await Promise.all(views.map((view) => view.save()));
    let planned = null as ReplacementPlan | null;
    await vault.process(file, (content) => {
      planned = plan(content);
      return planned?.content ?? content;
    });
    return planned;
  }

  private confirm({ title, message, action }: Question) {
    return new Promise<boolean>((resolve) => {
      const modal = new Modal(this.app);
      let confirmed = false;

      modal.setTitle(title).setContent(message);
      const buttons = modal.modalEl.createDiv('modal-button-container');
      new ButtonComponent(buttons)
        .setButtonText(action)
        .setDestructive()
        .setCta()
        .onClick(() => {
          confirmed = true;
          modal.close();
        });
      new ButtonComponent(buttons).setButtonText(t.cancel).onClick(() => modal.close());

      modal.onClose = () => resolve(confirmed);
      modal.open();
    });
  }

  /** A tab of the main area that already shows the file */
  private findLeaf(path: string) {
    const leaves: WorkspaceLeaf[] = [];
    this.app.workspace.iterateRootLeaves((leaf) => {
      if (leaf.getViewState().state?.['file'] === path) {
        leaves.push(leaf);
      }
    });
    return leaves[0];
  }
}
