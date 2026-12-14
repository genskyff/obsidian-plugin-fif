import { debounce, getLanguage, Platform, Plugin, TFolder } from 'obsidian';

import { setLanguage, t } from './i18n';
import { escapeGlob } from './search/glob';
import { parseSettings, type Settings } from './settings';
import { FindInFilesSettingTab } from './settings-tab';
import type { SearchOptions } from './stores/search';
import { SearchView, VIEW_TYPE } from './view';

import './index.css';

export default class FindInFilesPlugin extends Plugin {
  // The setting tab reads and writes this object in place
  declare settings: Settings;

  /** Hands the settings to the open views, once the user pauses changing them */
  readonly applySettings = debounce(
    () => {
      for (const { view } of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
        if (view instanceof SearchView) {
          view.applySettings({ ...this.settings });
        }
      }
    },
    300,
    true,
  );

  override async onload() {
    setLanguage(getLanguage());
    this.settings = parseSettings(await this.loadData());

    this.registerView(VIEW_TYPE, (leaf) => new SearchView(leaf, { ...this.settings }));
    this.addSettingTab(new FindInFilesSettingTab(this));

    // The mobile app lists the view in its sidebar: an icon in the ribbon would be a second way in
    if (Platform.isDesktop) {
      this.addRibbonIcon('text-search', t.title, () => void this.openSearch({}));
    }

    this.addCommand({
      id: 'open',
      name: t.openSearch,
      callback: () => void this.openSearch(this.selectedText()),
    });
    this.addCommand({
      id: 'open-replace',
      name: t.openReplace,
      callback: () => void this.openSearch({ ...this.selectedText(), showReplace: true }),
    });

    const steps = [
      ['next-result', t.nextResult, 1],
      ['previous-result', t.previousResult, -1],
    ] as const;
    for (const [id, name, delta] of steps) {
      this.addCommand({
        id,
        name,
        checkCallback: (checking) => {
          const view = this.app.workspace
            .getLeavesOfType(VIEW_TYPE)
            .map((leaf) => leaf.view)
            .find((view): view is SearchView => view instanceof SearchView && view.hasResults());
          if (view && !checking) {
            view.step(delta);
          }
          return view !== undefined;
        },
      });
    }

    this.registerEvent(
      this.app.workspace.on('file-menu', (menu, file) => {
        if (file instanceof TFolder) {
          menu.addItem((item) =>
            item
              .setTitle(t.findInFolder)
              .setIcon('text-search')
              .onClick(
                () =>
                  void this.openSearch({
                    include: file.isRoot() ? '' : `./${escapeGlob(file.path)}`,
                    showDetails: true,
                  }),
              ),
          );
        }
      }),
    );
  }

  override onUserEnable() {
    void this.app.workspace.ensureSideLeaf(VIEW_TYPE, 'left', { reveal: true });
  }

  /** The text selected in the editor, as the pattern to start from */
  private selectedText(): Partial<SearchOptions> {
    const selection = this.app.workspace.activeEditor?.editor?.getSelection() ?? '';
    return selection === '' || selection.includes('\n') ? {} : { pattern: selection };
  }

  /** Shows the search view with the keyboard focus in its search field */
  private async openSearch(options: Partial<SearchOptions>) {
    const leaf = await this.app.workspace.ensureSideLeaf(VIEW_TYPE, 'left', { reveal: true });
    if (leaf.view instanceof SearchView) {
      leaf.view.focusSearch(options);
    }
  }
}
