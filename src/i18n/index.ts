import en, { type Strings } from './en';
import ja from './ja';
import zh from './zh';
import zhTW from './zh-TW';

// By the code that Obsidian gives its languages
const LANGUAGES = new Map<string, Strings>([
  ['en', en],
  ['ja', ja],
  ['zh', zh],
  ['zh-TW', zhTW],
]);

/** The texts of the interface: English until `setLanguage` finds the ones of another language */
export let t: Strings = en;

/** A language without texts of its own gets the English ones */
export const setLanguage = (code: string) => {
  t = LANGUAGES.get(code) ?? en;
};
