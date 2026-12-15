import { pickKnown } from './utils/stored';

/** Every toggle but `smartCase` is worded so that it is off by default */
export interface Settings {
  smartCase: boolean;
  searchOnEnter: boolean;
  hideLineNumbers: boolean;
  /** Also leaves out what the search of Obsidian itself leaves out, unless a search turns that off */
  followObsidian: boolean;
  /**
   * Glob patterns left out of every search, unless a search turns them off. A pattern that starts
   * with `!` is an exception: what it matches is searched whatever else leaves it out.
   */
  exclude: string;
  maxResults: number;
}

export const DEFAULT_SETTINGS: Settings = {
  smartCase: true,
  searchOnEnter: false,
  hideLineNumbers: false,
  followObsidian: false,
  exclude: '',
  maxResults: 5_000,
};

export const isValidMaxResults = (value: number) => Number.isInteger(value) && value >= 1;

/** Reads the settings from the data stored by the plugin */
export const parseSettings = (data: unknown): Settings => {
  const settings = { ...DEFAULT_SETTINGS, ...pickKnown(DEFAULT_SETTINGS, data) };
  if (!isValidMaxResults(settings.maxResults)) {
    settings.maxResults = DEFAULT_SETTINGS.maxResults;
  }
  return settings;
};
