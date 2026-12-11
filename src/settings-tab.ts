import { PluginSettingTab, type SettingDefinitionItem } from 'obsidian';

import type FindInFilesPlugin from './main';
import { DEFAULT_SETTINGS, isValidMaxResults, type Settings } from './settings';

export class FindInFilesSettingTab extends PluginSettingTab {
  private readonly plugin: FindInFilesPlugin;

  constructor(plugin: FindInFilesPlugin) {
    super(plugin.app, plugin);
    this.plugin = plugin;
  }

  override getSettingDefinitions(): SettingDefinitionItem<keyof Settings>[] {
    return [
      {
        name: 'Search on Enter only',
        desc: 'Only search when you press Enter, instead of while you are typing.',
        control: { type: 'toggle', key: 'searchOnEnter' },
      },
      {
        name: 'Always ignore case',
        desc: 'Ignore case even when the search text contains a capital letter, which otherwise makes the search match case. The match case option of a search still applies.',
        control: { type: 'toggle', key: 'alwaysIgnoreCase' },
      },
      {
        name: 'Hide line numbers',
        desc: 'Leave out the line number next to each result.',
        control: { type: 'toggle', key: 'hideLineNumbers' },
      },
      {
        name: 'Excluded files',
        desc: 'Files and folders to leave out of every search, as glob patterns separated by commas. Version control folders such as .git, the configuration folder of Obsidian and its trash are left out too. A pattern that starts with ! is an exception: what it matches is searched whatever else leaves it out. A search can turn all of this off from its files to exclude field.',
        control: { type: 'text', key: 'exclude', placeholder: 'archive, *.csv, !archive/pinned' },
      },
      {
        name: "Follow Obsidian's file settings",
        desc: "Also leave out what Obsidian's own search leaves out: hidden files, the files of its excluded files setting, and the file types it does not show unless it detects all file extensions. A search can turn this off from its files to exclude field.",
        control: { type: 'toggle', key: 'followObsidian' },
      },
      {
        name: 'Maximum results',
        desc: 'A search stops once it has found this many results.',
        control: {
          type: 'number',
          key: 'maxResults',
          // What an emptied field goes back to
          defaultValue: DEFAULT_SETTINGS.maxResults,
          min: 1,
          step: 1,
          validate: (value) =>
            isValidMaxResults(value) ? undefined : 'Enter a whole number above zero.',
        },
      },
    ];
  }

  override async setControlValue(key: string, value: unknown) {
    await super.setControlValue(key, value);
    this.plugin.applySettings();
  }
}
