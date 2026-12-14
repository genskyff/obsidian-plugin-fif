import { escapeRegExp } from './escape';

const isValidRegExp = (source: string) => {
  try {
    new RegExp(source, 'u');
    return true;
  } catch {
    return false;
  }
};

/** Index of the bracket that closes the one at `open`, skipping nested pairs and escaped characters */
const findClosing = (text: string, open: number, opener: string, closer: string) => {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const char = text[i];
    if (char === '\\') {
      i++;
    } else if (char === opener) {
      depth++;
    } else if (char === closer && --depth === 0) {
      return i;
    }
  }
  return -1;
};

/** Where the character class that opens at `open` closes, or -1 when the bracket stands for itself */
const findClassEnd = (text: string, open: number) => text.indexOf(']', open + 2);

/** Splits on commas, except inside braces or a character class, or after a backslash */
const splitTopLevel = (text: string) => {
  const parts: string[] = [];
  let depth = 0;
  let current = '';

  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char === '\\' && i + 1 < text.length) {
      current += char + text[++i];
    } else if (char === '[' && findClassEnd(text, i) !== -1) {
      const close = findClassEnd(text, i);
      current += text.slice(i, close + 1);
      i = close;
    } else if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      if (char === '{') {
        depth++;
      } else if (char === '}' && depth > 0) {
        depth--;
      }
      current += char;
    }
  }
  parts.push(current);

  return parts;
};

const toRegexSource = (glob: string): string => {
  let source = '';

  for (let i = 0; i < glob.length; i++) {
    const char = glob[i]!;

    if (char === '\\' && i + 1 < glob.length) {
      source += escapeRegExp(glob[++i]!);
    } else if (char === '*') {
      if (glob[i + 1] !== '*') {
        source += '[^/]*';
        continue;
      }
      while (glob[i + 1] === '*') {
        i++;
      }
      if (glob[i + 1] === '/') {
        // `**/` also matches no folder at all
        source += '(?:.*/)?';
        i++;
      } else {
        source += '.*';
      }
    } else if (char === '?') {
      source += '[^/]';
    } else if (char === '{') {
      const close = findClosing(glob, i, '{', '}');
      if (close === -1) {
        source += '\\{';
        continue;
      }
      const alternatives = splitTopLevel(glob.slice(i + 1, close)).map(toRegexSource);
      source += `(?:${alternatives.join('|')})`;
      i = close;
    } else if (char === '[') {
      const close = findClassEnd(glob, i);
      if (close === -1) {
        source += '\\[';
        continue;
      }
      const body = glob.slice(i + 1, close);
      const negated = body.startsWith('!') || body.startsWith('^');
      const members = (negated ? body.slice(1) : body).replace(/[\\\]^]/g, '\\$&');
      const charClass = `[${negated ? '^' : ''}${members}]`;
      // A reversed range such as [z-a] is not a character class
      if (!isValidRegExp(charClass)) {
        source += '\\[';
        continue;
      }
      // Like `*` and `?`, a class stays within one name of the path
      source += `(?!/)${charClass}`;
      i = close;
    } else {
      source += escapeRegExp(char);
    }
  }

  return source;
};

/** The patterns without braces that a pattern stands for */
export const expandBraces = (pattern: string): string[] => {
  const open = pattern.indexOf('{');
  const close = open === -1 ? -1 : findClosing(pattern, open, '{', '}');
  if (close === -1) {
    return [pattern];
  }
  return splitTopLevel(pattern.slice(open + 1, close)).flatMap((alternative) =>
    expandBraces(pattern.slice(0, open) + alternative + pattern.slice(close + 1)),
  );
};

/** Whether a pattern is anchored to the vault root, because it starts with `./` or `/` */
export const isAnchored = (pattern: string) => /^\.?\//.test(pattern);

/** The patterns of a "files to include" or "files to exclude" field */
export const splitPatterns = (input: string) =>
  splitTopLevel(input)
    .map((pattern) => pattern.trim().replace(/\/+$/, ''))
    .filter((pattern) => pattern !== '' && pattern !== '.');

/**
 * Compiles comma-separated lists of glob patterns into a test for vault-relative paths.
 * A pattern matches files and folders of that name anywhere in the vault, with everything inside
 * a matched folder. A pattern starting with `./` or `/` is anchored to the vault root.
 * Returns `null` when the lists are empty.
 */
export const compileGlobs = (...inputs: string[]): ((path: string) => boolean) | null => {
  const sources = inputs.flatMap(splitPatterns).map((pattern) => {
    const body = toRegexSource(pattern.replace(/^\.?\/+/, ''));
    return `${isAnchored(pattern) ? '' : '(?:.*/)?'}${body}(?:/.*)?`;
  });

  if (sources.length === 0) {
    return null;
  }

  const regex = new RegExp(`^(?:${sources.join('|')})$`, 'iu');
  return (path) => regex.test(path);
};

/** Escapes a vault path so that it can be used as a pattern for exactly that path */
export const escapeGlob = (path: string) => path.replace(/[\\,{}[\]*?]/g, '\\$&');
