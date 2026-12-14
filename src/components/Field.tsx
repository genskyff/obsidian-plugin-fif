import { type FC, type ReactNode, useEffect, useRef, useState } from 'react';

import { t } from '@/i18n';

const MAX_ROWS = 6;

interface Props {
  value: string;
  /** Names the field, and stands in for an empty value */
  label: string;
  /** Counts the requests to move the keyboard focus to the field */
  focusRequest?: number;
  /** Earlier values to go through with the arrow keys, the latest one last */
  history?: string[];
  /** `settled` is false while an input method is still composing the text */
  onChange: (value: string, settled: boolean) => void;
  onEnter: () => void;
  /** The toggles and buttons at the end of the field */
  children: ReactNode;
}

/** A text field that grows with its lines and holds its own buttons */
const Field: FC<Props> = ({
  value,
  label,
  focusRequest = 0,
  history = [],
  onChange,
  onEnter,
  children,
}) => {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const [focused, setFocused] = useState(false);
  // The earlier values being gone through, ending with the text that the user left for them
  const [recalled, setRecalled] = useState<{ entries: string[]; index: number } | null>(null);

  /** Shows the value before or after the current one, if the caret is on the line to leave from */
  const recall = (delta: 1 | -1, { selectionStart, selectionEnd }: HTMLTextAreaElement) => {
    const onEdgeLine =
      delta === -1
        ? !value.slice(0, selectionStart).includes('\n')
        : !value.slice(selectionEnd).includes('\n');
    // Anything typed since starts over from the latest values
    const { entries, index } =
      recalled?.entries[recalled.index] === value
        ? recalled
        : { entries: [...history.filter((entry) => entry !== value), value], index: Infinity };
    const next = Math.min(index, entries.length - 1) + delta;
    if (!onEdgeLine || next < 0 || next >= entries.length) {
      return false;
    }
    setRecalled({ entries, index: next });
    onChange(entries[next]!, true);
    return true;
  };

  useEffect(() => {
    if (focusRequest > 0) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [focusRequest]);

  return (
    <div className="fif-field">
      <textarea
        ref={inputRef}
        rows={Math.min(value.split('\n').length, MAX_ROWS)}
        value={value}
        placeholder={focused && history.length > 0 ? t.withHistory(label) : label}
        aria-label={label}
        spellCheck={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(event) => onChange(event.target.value, !composing.current)}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={(event) => {
          composing.current = false;
          onChange(event.currentTarget.value, true);
        }}
        onKeyDown={(event) => {
          // Shift+Enter adds a line
          if (event.nativeEvent.isComposing) {
            return;
          }
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            onEnter();
          } else if (
            (event.key === 'ArrowUp' && recall(-1, event.currentTarget)) ||
            (event.key === 'ArrowDown' && recall(1, event.currentTarget))
          ) {
            event.preventDefault();
          }
        }}
      />
      <div className="fif-field-actions">{children}</div>
    </div>
  );
};

export default Field;
