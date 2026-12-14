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
        desc: 'Search when you press Enter, not as you type.',
        control: { type: 'toggle', key: 'searchOnEnter' },
      },
      {
        name: 'Always ignore case',
        desc: 'Ignore case even when the search text has capital letters.',
        control: { type: 'toggle', key: 'alwaysIgnoreCase' },
      },
      {
        name: 'Hide line numbers',
        desc: 'Hide the line number of each result.',
        control: { type: 'toggle', key: 'hideLineNumbers' },
      },
      {
        name: "Follow Obsidian's file settings",
        desc: "Also leave out what Obsidian's search leaves out, such as hidden files.",
        control: { type: 'toggle', key: 'followObsidian' },
      },
      {
        name: 'Excluded files',
        desc: 'Patterns to leave out of every search, separated by commas. Start one with ! for an exception.',
        control: { type: 'text', key: 'exclude', placeholder: 'e.g. *.log, !a.log' },
      },
      {
        name: 'Maximum results',
        desc: 'Stop a search once it has this many results.',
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
