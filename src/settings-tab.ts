import { PluginSettingTab, type SettingDefinitionItem } from 'obsidian';

import { t } from './i18n';
import type FindInFilesPlugin from './main';
import { DEFAULT_SETTINGS, isValidMaxResults, type Settings } from './settings';

export class FindInFilesSettingTab extends PluginSettingTab {
  private readonly plugin: FindInFilesPlugin;

  constructor(plugin: FindInFilesPlugin) {
    super(plugin.app, plugin);
    this.plugin = plugin;
  }

  override getSettingDefinitions(): SettingDefinitionItem<keyof Settings>[] {
    const {
      searchOnEnter,
      alwaysIgnoreCase,
      hideLineNumbers,
      followObsidian,
      exclude,
      maxResults,
    } = t.settings;
    return [
      { ...searchOnEnter, control: { type: 'toggle', key: 'searchOnEnter' } },
      { ...alwaysIgnoreCase, control: { type: 'toggle', key: 'alwaysIgnoreCase' } },
      { ...hideLineNumbers, control: { type: 'toggle', key: 'hideLineNumbers' } },
      { ...followObsidian, control: { type: 'toggle', key: 'followObsidian' } },
      {
        name: exclude.name,
        desc: exclude.desc,
        control: { type: 'text', key: 'exclude', placeholder: exclude.placeholder },
      },
      {
        name: maxResults.name,
        desc: maxResults.desc,
        control: {
          type: 'number',
          key: 'maxResults',
          // What an emptied field goes back to
          defaultValue: DEFAULT_SETTINGS.maxResults,
          min: 1,
          step: 1,
          validate: (value) => (isValidMaxResults(value) ? undefined : maxResults.invalid),
        },
      },
    ];
  }

  override async setControlValue(key: string, value: unknown) {
    await super.setControlValue(key, value);
    this.plugin.applySettings();
  }
}
