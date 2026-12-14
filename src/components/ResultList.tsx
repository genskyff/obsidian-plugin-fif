import { ChevronDown, Folder, Replace, X } from 'lucide-react';
import { Platform } from 'obsidian';
import {
  type CSSProperties,
  type FC,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { t } from '@/i18n';
import type { Match } from '@/search/matcher';
import { buildReplacement } from '@/search/replace';
import { buildRows, type Row, rowPath } from '@/search/tree';
import { useSearch, useSearchStore } from '@/stores/context';
import type { Selection } from '@/stores/search';

import IconButton from './IconButton';

// Rows rendered beyond each edge of the visible area, so that scrolling does not show gaps
const OVERSCAN = 10;

const selectionOf = (row: Row): Selection => ({
  path: rowPath(row),
  index: row.kind === 'match' ? row.index : null,
});

const isSame = (row: Row, selection: Selection | null) => {
  const { path, index } = selectionOf(row);
  return selection !== null && path === selection.path && index === selection.index;
};

const wantsNewTab = (event: MouseEvent) => event.metaKey || event.ctrlKey || event.button === 1;

/** Scrolls just far enough to bring a row into view */
const scrollToRow = (list: HTMLElement, index: number, rowHeight: number) => {
  const top = index * rowHeight;
  if (top < list.scrollTop) {
    list.scrollTop = top;
  } else if (top + rowHeight > list.scrollTop + list.clientHeight) {
    list.scrollTop = top + rowHeight - list.clientHeight;
  }
};

/** A click on one of the buttons of a row is not a click on the row */
const isOnAction = (event: MouseEvent) =>
  (event.target as Element).closest('.fif-row-actions') !== null;

/** The replacement as one line of a row, cut short on a whole character */
const flatten = (text: string) =>
  text
    .slice(0, 250)
    .replace(/[\ud800-\udbff]$/, '')
    .replace(/\r?\n/g, '↵');

interface RowActions {
  /** Names the replace button; `null` while nothing is to be replaced */
  replaceLabel: string | null;
  onReplace: () => void;
  onDismiss: () => void;
}

const Actions: FC<RowActions> = ({ replaceLabel, onReplace, onDismiss }) => (
  <span className="fif-row-actions">
    {replaceLabel !== null && (
      <IconButton icon={Replace} label={replaceLabel} onClick={onReplace} />
    )}
    <IconButton icon={X} label={t.dismiss} onClick={onDismiss} />
  </span>
);

/** The row of a file or of a folder, which shows or hides the rows below it */
const GroupRow: FC<{
  isFolder: boolean;
  name: string;
  /** Where a file is, when the list does not show that as a tree */
  folder: string;
  count: number;
  collapsed: boolean;
  selected: boolean;
  depth: number;
  actions: RowActions;
  onClick: () => void;
}> = ({ isFolder, name, folder, count, collapsed, selected, depth, actions, onClick }) => (
  // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the tree handles the keys of its rows
  <div
    className={`tree-item-self is-clickable fif-row${selected ? ' is-active' : ''}`}
    role="treeitem"
    aria-level={depth + 1}
    aria-expanded={!collapsed}
    aria-selected={selected}
    tabIndex={-1}
    style={{ '--fif-depth': depth } as CSSProperties}
    onClick={(event) => {
      if (!isOnAction(event)) {
        onClick();
      }
    }}
  >
    <span className={`collapse-icon fif-collapse-icon${collapsed ? ' is-collapsed' : ''}`}>
      <ChevronDown className="svg-icon" />
    </span>
    {isFolder && <Folder className="svg-icon fif-folder-icon" />}
    <span className="fif-file-name">{name}</span>
    <span className="fif-file-folder">{folder}</span>
    <Actions {...actions} />
    <span className="tree-item-flair-outer">
      <span className="tree-item-flair">{count}</span>
    </span>
  </div>
);

const MatchRow: FC<{
  match: Match;
  selected: boolean;
  depth: number;
  showLineNumber: boolean;
  /** What the match turns into; `null` while there is nothing to show for it */
  replacement: string | null;
  actions: RowActions;
  onOpen: (event: MouseEvent, focus: boolean) => void;
}> = ({
  match: { line, preview },
  selected,
  depth,
  showLineNumber,
  replacement,
  actions,
  onOpen,
}) => {
  const open = (event: MouseEvent, focus: boolean) => {
    if (!isOnAction(event)) {
      onOpen(event, focus);
    }
  };

  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the tree handles the keys of its rows
    <div
      className={`tree-item-self is-clickable fif-row fif-match-row${selected ? ' is-active' : ''}`}
      role="treeitem"
      aria-level={depth + 1}
      aria-selected={selected}
      tabIndex={-1}
      style={{ '--fif-depth': depth } as CSSProperties}
      // On mobile a tap takes the focus, as it does in core search: only that closes the drawer
      // that lies over the note
      onClick={(event) => open(event, Platform.isMobile)}
      onAuxClick={(event) => {
        // The middle button; a right click also arrives here
        if (event.button === 1) {
          open(event, false);
        }
      }}
      onDoubleClick={(event) => open(event, true)}
    >
      <span className="fif-match-text">
        {preview.before}
        <span
          className={`search-result-file-matched-text${replacement === null ? '' : ' fif-replaced'}`}
        >
          {preview.inside}
        </span>
        {replacement !== null && <span className="fif-replacement">{replacement}</span>}
        {preview.after}
      </span>
      {showLineNumber && <span className="fif-line-number">{line + 1}</span>}
      <Actions {...actions} />
    </div>
  );
};

const ResultList: FC<{ rows: Row[] }> = ({ rows }) => {
  const asTree = useSearch((state) => state.asTree);
  const selected = useSearch((state) => state.selected);
  const generation = useSearch((state) => state.generation);
  const showLineNumbers = useSearch((state) => !state.settings.hideLineNumbers);
  const searched = useSearch((state) => state.searched);
  const showReplace = useSearch((state) => state.showReplace);
  const replacement = useSearch((state) => state.replacement);
  const preserveCase = useSearch((state) => state.preserveCase);
  const replace = useSearch((state) => state.replace);
  const dismiss = useSearch((state) => state.dismiss);
  const select = useSearch((state) => state.select);
  const open = useSearch((state) => state.open);
  const preview = useSearch((state) => state.preview);
  const toggleCollapsed = useSearch((state) => state.toggleCollapsed);

  const listRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [metrics, setMetrics] = useState({ rowHeight: 24, height: 0 });

  useLayoutEffect(() => {
    const list = listRef.current!;
    const probe = probeRef.current!;
    const measure = () => {
      const rowHeight = Math.ceil(probe.getBoundingClientRect().height);
      const height = list.clientHeight;
      // Both are zero while the view is hidden
      if (rowHeight > 0) {
        setMetrics((previous) =>
          previous.rowHeight === rowHeight && previous.height === height
            ? previous
            : { rowHeight, height },
        );
      }
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    observer.observe(probe);
    return () => observer.disconnect();
  }, []);

  // A new search starts at the top of its results
  useEffect(() => {
    listRef.current!.scrollTop = 0;
  }, [generation]);

  const replaceOptions =
    showReplace && searched ? { replacement, isRegex: searched.isRegex, preserveCase } : null;

  const { rowHeight, height } = metrics;

  // A command moved the selection, possibly to a row that is far out of view
  const store = useSearchStore();
  const revealRequest = useSearch((state) => state.revealRequest);
  useEffect(() => {
    const { files, collapsed, asTree, selected } = store.getState();
    const index = buildRows(files, collapsed, asTree).findIndex((row) => isSame(row, selected));
    if (revealRequest > 0 && index !== -1) {
      scrollToRow(listRef.current!, index, rowHeight);
    }
  }, [revealRequest, store, rowHeight]);

  const first = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN);
  const last = Math.min(rows.length, Math.ceil((scrollTop + height) / rowHeight) + OVERSCAN);

  const moveTo = (index: number) => {
    const row = rows[Math.min(Math.max(index, 0), rows.length - 1)];
    if (!row) {
      return;
    }
    const selection = selectionOf(row);
    select(selection);
    // On a phone the drawer hides the notes, and one opened behind it shifts the workspace sideways
    if (!Platform.isPhone) {
      preview(selection);
    }
    scrollToRow(listRef.current!, rows.indexOf(row), rowHeight);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const current = rows.findIndex((row) => isSame(row, selected));
    const row = rows[current];

    if (event.key === 'ArrowDown') {
      moveTo(current + 1);
    } else if (event.key === 'ArrowUp') {
      moveTo(current - 1);
    } else if (!row) {
      return;
    } else if (event.key === 'ArrowLeft') {
      if (row.kind !== 'match' && !row.collapsed) {
        toggleCollapsed(rowPath(row));
      } else {
        // The row that this one is under, if it is under any
        let parent = current - 1;
        while (parent >= 0 && rows[parent]!.depth >= row.depth) {
          parent--;
        }
        if (parent >= 0) {
          moveTo(parent);
        }
      }
    } else if (event.key === 'ArrowRight') {
      if (row.kind === 'match') {
        return;
      }
      if (row.collapsed) {
        toggleCollapsed(rowPath(row));
      } else {
        moveTo(current + 1);
      }
    } else if (event.key === 'Enter') {
      if (row.kind === 'match') {
        open(selectionOf(row), { focus: true, newTab: false });
      } else {
        toggleCollapsed(rowPath(row));
      }
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      dismiss(selectionOf(row));
    } else {
      return;
    }
    event.preventDefault();
  };

  return (
    <div
      ref={listRef}
      className="fif-results"
      role="tree"
      aria-label={t.results}
      tabIndex={0}
      style={{ '--fif-row-height': `${rowHeight}px` } as CSSProperties}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      onKeyDown={onKeyDown}
    >
      <div ref={probeRef} className="tree-item-self fif-row fif-row-probe" aria-hidden="true" />
      <div style={{ height: rows.length * rowHeight }}>
        <div style={{ transform: `translateY(${first * rowHeight}px)` }}>
          {rows.slice(first, last).map((row) => {
            const selection = selectionOf(row);
            const actions = {
              replaceLabel: !replaceOptions
                ? null
                : row.kind === 'match'
                  ? t.replace
                  : t.replaceAll,
              onReplace: () => void replace(selection),
              onDismiss: () => dismiss(selection),
            };

            if (row.kind === 'match') {
              const match = row.file.matches[row.index]!;
              return (
                <MatchRow
                  key={`${selection.path}\n${row.index}`}
                  match={match}
                  selected={isSame(row, selected)}
                  depth={row.depth}
                  showLineNumber={showLineNumbers}
                  replacement={
                    replaceOptions && replacement !== ''
                      ? flatten(buildReplacement(match, replaceOptions))
                      : null
                  }
                  actions={actions}
                  onOpen={(event, focus) => {
                    select(selection);
                    open(selection, { focus, newTab: wantsNewTab(event) });
                  }}
                />
              );
            }

            // A tree shows where a file is by the rows above it
            const slash = row.kind === 'file' ? row.file.path.lastIndexOf('/') : -1;
            return (
              <GroupRow
                key={selection.path}
                isFolder={row.kind === 'folder'}
                name={
                  row.kind === 'folder'
                    ? row.label
                    : row.file.path.slice(slash + 1).replace(/\.md$/, '')
                }
                folder={
                  row.kind === 'folder' || asTree ? '' : row.file.path.slice(0, Math.max(slash, 0))
                }
                count={row.kind === 'folder' ? row.count : row.file.matches.length}
                collapsed={row.collapsed}
                selected={isSame(row, selected)}
                depth={row.depth}
                actions={actions}
                onClick={() => {
                  select(selection);
                  toggleCollapsed(selection.path);
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default ResultList;
