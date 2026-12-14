import { escapeRegExp } from './escape';

export interface QueryOptions {
  pattern: string;
  isRegex: boolean;
  matchCase: boolean;
  wholeWord: boolean;
  /** Match case as soon as the pattern contains a capital letter */
  smartCase?: boolean;
}

export interface CompiledQuery {
  /** Global and sticky-free; `lastIndex` is reset by the matcher before every scan */
  regex: RegExp;
  /** The pattern was a regular expression, so a replacement may refer to its capture groups */
  isRegex: boolean;
  wholeWord: boolean;
  /**
   * Match each line on its own. A regular expression that names no line break must not match
   * across lines, even through `\s` or a negated character class.
   */
  byLine: boolean;
}

/** `reason` is what the engine holds against the expression, in its own words */
export type CompileResult = { ok: true; query: CompiledQuery } | { ok: false; reason: string };

/** True when the expression itself spells out a line break: a raw one, `\n` or `\r` */
const namesLineBreak = (source: string) => {
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '\n') {
      return true;
    }
    if (char === '\\') {
      i++;
      if (source[i] === 'n' || source[i] === 'r') {
        return true;
      }
    }
  }
  return false;
};

/** An escape such as `\S` or `\D` is not a capital letter of the text being searched for */
const hasCapital = (pattern: string, isRegex: boolean) => {
  const text = isRegex ? pattern.replace(/\\./g, '') : pattern;
  return text !== text.toLowerCase();
};

export const compileQuery = ({
  pattern,
  isRegex,
  matchCase,
  wholeWord,
  smartCase = false,
}: QueryOptions): CompileResult => {
  // A pasted multi-line literal should also match files with CRLF line endings
  const source = isRegex ? pattern : escapeRegExp(pattern).replace(/\n/g, '\\r?\\n');
  const caseSensitive = matchCase || (smartCase && hasCapital(pattern, isRegex));
  const flags = caseSensitive ? 'gmu' : 'gimu';

  try {
    return {
      ok: true,
      query: {
        regex: new RegExp(source, flags),
        isRegex,
        wholeWord,
        byLine: isRegex && !namesLineBreak(pattern),
      },
    };
  } catch (error) {
    // Engines word it as "Invalid regular expression: /source/flags: reason"
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, reason: message.slice(message.lastIndexOf(': ') + 2) };
  }
};
