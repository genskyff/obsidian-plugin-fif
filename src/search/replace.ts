import { findMatches, type Match } from './matcher';
import type { CompiledQuery } from './query';

export interface ReplaceOptions {
  replacement: string;
  isRegex: boolean;
  preserveCase: boolean;
}

type Captured = Pick<Match, 'text' | 'captures' | 'groups'>;

const ESCAPES: Record<string, string> = { n: '\n', t: '\t', '\\': '\\' };

/**
 * Expands the replacement of a regular expression search: `$1`, `$&`, `$<name>` and `$$` as in
 * String.prototype.replace, `$0` for the whole match, and the escapes `\n`, `\t` and `\\`.
 */
const expand = (template: string, { text, captures = [text], groups }: Captured) => {
  let result = '';

  for (let i = 0; i < template.length; i++) {
    const char = template[i]!;
    const next = template[i + 1];

    if (char === '\\' && next !== undefined && next in ESCAPES) {
      result += ESCAPES[next];
      i++;
    } else if (char !== '$' || next === undefined) {
      result += char;
    } else if (next === '$') {
      result += '$';
      i++;
    } else if (next === '&') {
      result += text;
      i++;
    } else if (next === '<' && groups) {
      const close = template.indexOf('>', i + 2);
      if (close === -1) {
        result += char;
      } else {
        const name = template.slice(i + 2, close);
        result += (Object.hasOwn(groups, name) && groups[name]) || '';
        i = close;
      }
    } else if (next >= '0' && next <= '9') {
      // Two digits win when such a group exists, as in String.prototype.replace
      const twoDigits = /^\d\d/.exec(template.slice(i + 1))?.[0];
      const digits = twoDigits && Number(twoDigits) < captures.length ? twoDigits : next;
      if (Number(digits) < captures.length) {
        result += captures[Number(digits)] ?? '';
        i += digits.length;
      } else {
        result += char;
      }
    } else {
      result += char;
    }
  }

  return result;
};

const hasCase = (text: string) => text.toLowerCase() !== text.toUpperCase();

/** The first character of a text that is not empty: two code units for a surrogate pair */
const initialOf = (text: string) => String.fromCodePoint(text.codePointAt(0)!);

const applyCase = (model: string, text: string) => {
  if (!hasCase(model) || text === '') {
    return text;
  }
  if (model === model.toUpperCase()) {
    return text.toUpperCase();
  }
  if (model === model.toLowerCase()) {
    return text.toLowerCase();
  }

  const first = initialOf(model);
  if (!hasCase(first)) {
    return text;
  }
  const initial = initialOf(text);
  return (
    (first === first.toUpperCase() ? initial.toUpperCase() : initial.toLowerCase()) +
    text.slice(initial.length)
  );
};

/** Gives `text` the capitalization of `model`: all caps, all lower case or a capital initial */
const withCaseOf = (model: string, text: string) => {
  // Words joined by hyphens or underscores keep their case one by one
  const separators = ['-', '_'].filter((separator) => {
    const parts = model.split(separator).length;
    return parts > 1 && parts === text.split(separator).length;
  });

  if (separators.length === 1) {
    const separator = separators[0]!;
    const models = model.split(separator);
    return text
      .split(separator)
      .map((part, index) => applyCase(models[index]!, part))
      .join(separator);
  }
  return applyCase(model, text);
};

/** The text that replaces `match` */
export const buildReplacement = (
  match: Captured,
  { replacement, isRegex, preserveCase }: ReplaceOptions,
) => {
  const text = isRegex ? expand(replacement, match) : replacement;
  return preserveCase ? withCaseOf(match.text, text) : text;
};

export interface Edit {
  start: number;
  end: number;
  text: string;
}

export interface ReplacementPlan {
  /** The content after the replacement */
  content: string;
  /** The same change as edits of the original content, in ascending order */
  edits: Edit[];
}

const position = ({ line, col }: Match) => `${line}:${col}`;

// An editor holds a file with other line endings than the disk does
const sameText = (a: string | undefined, b: string | undefined) =>
  a === b || a?.replaceAll('\r\n', '\n') === b?.replaceAll('\r\n', '\n');

/**
 * Whether `match` is the one found `earlier`, going by the text of its line and by its captures.
 * Another occurrence of the same text can sit at the line and column that the earlier one had.
 */
const isSame = (match: Match, earlier: Match) => {
  const captures = earlier.captures ?? [earlier.text];
  return (
    match.lineHash === earlier.lineHash &&
    (match.captures ?? [match.text]).every((capture, index) => sameText(capture, captures[index]))
  );
};

/**
 * Finds matches found earlier in the current `content` of their file. The content is searched
 * again, so that no stale offset is trusted. A match comes back as `null` unless the same one is
 * still at its line and column: the file changed since the search.
 */
export const relocate = (content: string, query: CompiledQuery, matches: Match[]) => {
  if (matches.length === 0) {
    return [];
  }
  const current = new Map(findMatches(content, query).map((match) => [position(match), match]));

  return matches.map((match) => {
    const found = current.get(position(match));
    return found && isSame(found, match) ? found : null;
  });
};

/**
 * Plans the replacement of `targets`, matches found earlier, in the current `content` of their
 * file. Returns `null` when one of them is gone, so that a changed file is left alone.
 */
export const planReplacement = (
  content: string,
  query: CompiledQuery,
  targets: Match[],
  options: ReplaceOptions,
): ReplacementPlan | null => {
  const edits: Edit[] = [];
  for (const match of relocate(content, query, targets)) {
    if (!match) {
      return null;
    }
    edits.push({ start: match.start, end: match.end, text: buildReplacement(match, options) });
  }
  edits.sort((a, b) => a.start - b.start);

  let result = '';
  let cursor = 0;
  for (const { start, end, text } of edits) {
    result += content.slice(cursor, start) + text;
    cursor = end;
  }
  return { content: result + content.slice(cursor), edits };
};

/** Where an offset outside the edited ranges ends up once the edits are applied */
export const shiftOffset = (edits: Edit[], offset: number) => {
  let shifted = offset;
  for (const { start, end, text } of edits) {
    if (end > offset) {
      break;
    }
    shifted += text.length - (end - start);
  }
  return shifted;
};
