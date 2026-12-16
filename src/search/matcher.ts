import type { CompiledQuery } from './query';

export interface Preview {
  before: string;
  inside: string;
  after: string;
}

export interface Match {
  /** Offsets into the searched content */
  start: number;
  end: number;
  /** Zero-based line of the match start, and the offset of the match within that line */
  line: number;
  col: number;
  /** A number for the text of that line: a match found again on another text is not the same one */
  lineHash: number;
  text: string;
  /** The whole match followed by its capture groups, kept only when the expression has groups */
  captures?: (string | undefined)[];
  groups?: Record<string, string | undefined>;
  preview: Preview;
}

interface LineSpan {
  line: number;
  start: number;
  end: number;
}

/** Width of the text shown before a match, in columns: a full-width character takes two */
const PREVIEW_BEFORE = 26;
const PREVIEW_TOTAL = 250;

const FULL_WIDTH =
  /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/;

const WORD_CHAR = /[\p{L}\p{M}\p{N}\p{Pc}]/u;
// Scripts written without spaces between words. Around their characters every position is a word
// boundary, otherwise "ID" would never be a whole word in "共通IDで".
const UNSPACED_SCRIPT =
  /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}]/u;

const isWordChar = (char: string | undefined) =>
  char !== undefined && WORD_CHAR.test(char) && !UNSPACED_SCRIPT.test(char);

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLowSurrogate = (code: number) => code >= 0xdc00 && code <= 0xdfff;

const charAt = (text: string, index: number) => {
  const code = text.codePointAt(index);
  return code === undefined ? undefined : String.fromCodePoint(code);
};

const charBefore = (text: string, index: number) => {
  if (index <= 0) {
    return undefined;
  }
  const isPair =
    index >= 2 &&
    isLowSurrogate(text.charCodeAt(index - 1)) &&
    isHighSurrogate(text.charCodeAt(index - 2));
  return text.slice(index - (isPair ? 2 : 1), index);
};

/** The index one character after `index`, never landing inside a surrogate pair */
const nextIndex = (text: string, index: number) =>
  index +
  (isHighSurrogate(text.charCodeAt(index)) && isLowSurrogate(text.charCodeAt(index + 1)) ? 2 : 1);

const isWholeWord = (text: string, start: number, end: number) => {
  if (start === end) {
    return true;
  }
  const startsInsideWord = isWordChar(charAt(text, start)) && isWordChar(charBefore(text, start));
  const endsInsideWord = isWordChar(charBefore(text, end)) && isWordChar(charAt(text, end));
  return !startsInsideWord && !endsInsideWord;
};

/**
 * Copies a substring. Engines represent a substring as a view into its source, so keeping a
 * match around would otherwise keep the content of its whole file in memory.
 */
const own = (text: string) => text.split('').join('');

/** A number that tells a text from another one, but for a coincidence too unlikely to count */
const hashOf = (text: string) => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  return hash;
};

/** `index`, or one less where it would cut a surrogate pair in two */
const beforePair = (text: string, index: number) =>
  isLowSurrogate(text.charCodeAt(index)) && isHighSurrogate(text.charCodeAt(index - 1))
    ? index - 1
    : index;

const buildPreview = (line: string, start: number, end: number): Preview => {
  let before = line.slice(0, start).trimStart();
  let cut = before.length;
  for (let width = 0; cut > 0; cut--) {
    width += FULL_WIDTH.test(before[cut - 1]!) ? 2 : 1;
    if (width > PREVIEW_BEFORE) {
      break;
    }
  }
  if (cut > 0) {
    // Start at the next word instead of in the middle of one
    while (cut < before.length && /\w/.test(before[cut]!) && /\w/.test(before[cut - 1]!)) {
      cut++;
    }
    if (isLowSurrogate(before.charCodeAt(cut))) {
      cut++;
    }
    before = `…${before.slice(cut).trimStart()}`;
  }

  const inside = line.slice(start, beforePair(line, Math.min(end, start + PREVIEW_TOTAL)));
  const afterEnd = beforePair(
    line,
    end + Math.max(PREVIEW_TOTAL - before.length - inside.length, 0),
  );
  return { before: own(before), inside: own(inside), after: own(line.slice(end, afterEnd)) };
};

/**
 * Where an offset into `content` lies, by line and column. Unlike the offset, they also hold in an
 * editor, which keeps no carriage returns.
 */
export const positionAt = (content: string, offset: number) => {
  let line = 0;
  let lineStart = 0;
  let lineBreak = content.indexOf('\n');
  while (lineBreak !== -1 && lineBreak < offset) {
    line++;
    lineStart = lineBreak + 1;
    lineBreak = content.indexOf('\n', lineStart);
  }
  return { line, col: offset - lineStart };
};

/**
 * Finds the matches of `query` in `content`, in document order.
 * Stops after `limit` matches.
 */
export const findMatches = (content: string, query: CompiledQuery, limit = Infinity): Match[] => {
  const { regex, wholeWord, byLine } = query;
  const matches: Match[] = [];
  // The offset of the line that `lineHash` is of: the matches of a line share its hash
  let hashedLine = -1;
  let lineHash = 0;

  // Scans one piece of the content: a single line, or everything at once.
  // `locate` returns the line that holds a match start, in offsets of that piece.
  const scan = (text: string, offset: number, locate: (start: number) => LineSpan) => {
    regex.lastIndex = 0;
    let result: RegExpExecArray | null;

    while (matches.length < limit && (result = regex.exec(text)) !== null) {
      const start = result.index;
      const end = start + result[0].length;

      if (wholeWord && !isWholeWord(text, start, end)) {
        // A whole word may still begin inside the rejected match
        regex.lastIndex = nextIndex(text, start);
        continue;
      }
      if (start === end) {
        // An empty match does not advance the expression by itself
        regex.lastIndex = nextIndex(text, start);
      }

      const span = locate(start);
      const hasCarriageReturn = span.end > span.start && text.charCodeAt(span.end - 1) === 13;
      const lineText = text.slice(span.start, hasCarriageReturn ? span.end - 1 : span.end);
      const col = start - span.start;
      if (offset + span.start !== hashedLine) {
        hashedLine = offset + span.start;
        lineHash = hashOf(lineText);
      }

      matches.push({
        start: offset + start,
        end: offset + end,
        line: span.line,
        col,
        lineHash,
        text: own(result[0]),
        ...(result.length > 1 && {
          captures: result.map((capture) => (capture === undefined ? undefined : own(capture))),
        }),
        ...(result.groups && {
          groups: Object.fromEntries(
            Object.entries(result.groups).map(([name, capture]) => [
              name,
              capture === undefined ? undefined : own(capture),
            ]),
          ),
        }),
        preview: buildPreview(lineText, col, Math.min(col + result[0].length, lineText.length)),
      });
    }
  };

  if (byLine) {
    let line = 0;
    let lineStart = 0;
    while (lineStart < content.length && matches.length < limit) {
      let lineEnd = content.indexOf('\n', lineStart);
      if (lineEnd === -1) {
        lineEnd = content.length;
      }
      const hasCarriageReturn = lineEnd > lineStart && content.charCodeAt(lineEnd - 1) === 13;
      const text = content.slice(lineStart, hasCarriageReturn ? lineEnd - 1 : lineEnd);
      const span = { line, start: 0, end: text.length };
      scan(text, lineStart, () => span);
      lineStart = lineEnd + 1;
      line++;
    }
  } else {
    // Matches come in ascending order, so the line cursor only ever moves forward
    let line = 0;
    let lineStart = 0;
    let lineBreak = content.indexOf('\n');
    scan(content, 0, (start) => {
      while (lineBreak !== -1 && lineBreak < start) {
        line++;
        lineStart = lineBreak + 1;
        lineBreak = content.indexOf('\n', lineStart);
      }
      return { line, start: lineStart, end: lineBreak === -1 ? content.length : lineBreak };
    });
  }

  return matches;
};
