import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Ellipsis,
  FileDiff,
  List,
  ListTree,
  ListX,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { type FC, type ReactNode, useRef } from 'react';

import { t } from '@/i18n';
import { buildRows } from '@/search/tree';
import { useSearch } from '@/stores/context';
import { countMatches, type SearchOptions } from '@/stores/search';

import IconButton from './IconButton';
import ResultList from './ResultList';
import { ReplaceField, SearchField } from './SearchField';

/** `allCollapsed` says that no row is left to collapse */
const Toolbar: FC<{ hasResults: boolean; allCollapsed: boolean }> = ({
  hasResults,
  allCollapsed,
}) => {
  const asTree = useSearch((state) => state.asTree);
  const search = useSearch((state) => state.search);
  const checkRepository = useSearch((state) => state.checkRepository);
  const clear = useSearch((state) => state.clear);
  const setOptions = useSearch((state) => state.setOptions);
  const setAllCollapsed = useSearch((state) => state.setAllCollapsed);

  return (
    <div className="nav-header">
      <div className="nav-buttons-container">
        <IconButton
          icon={RefreshCw}
          label={t.refresh}
          className="nav-action-button"
          onClick={() => {
            checkRepository();
            search('now');
          }}
        />
        <IconButton
          icon={ListX}
          label={t.clearResults}
          className="nav-action-button"
          onClick={clear}
        />
        <IconButton
          icon={asTree ? List : ListTree}
          label={asTree ? t.viewAsList : t.viewAsTree}
          className="nav-action-button"
          onClick={() => setOptions({ asTree: !asTree })}
        />
        {hasResults && (
          <IconButton
            icon={allCollapsed ? ChevronsUpDown : ChevronsDownUp}
            label={allCollapsed ? t.expandAll : t.collapseAll}
            className="nav-action-button"
            onClick={() => setAllCollapsed(!allCollapsed)}
          />
        )}
      </div>
    </div>
  );
};

const FilterField: FC<{ option: 'include' | 'exclude'; label: string; actions: ReactNode }> = ({
  option,
  label,
  actions,
}) => {
  const value = useSearch((state) => state[option]);
  const setOptions = useSearch((state) => state.setOptions);
  const search = useSearch((state) => state.search);
  const composing = useRef(false);

  return (
    <div className="fif:flex fif:flex-col fif:gap-1">
      <span className="fif:text-(length:--font-ui-smaller) fif:text-(--text-muted)">{label}</span>
      <div className="fif-field">
        <input
          type="text"
          value={value}
          placeholder={t.patterns}
          aria-label={label}
          spellCheck={false}
          onChange={({ target: { value } }) => {
            setOptions(option === 'include' ? { include: value } : { exclude: value });
            if (!composing.current) {
              search('typing');
            }
          }}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
            search('typing');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              search('now');
            }
          }}
        />
        <div className="fif-field-actions">{actions}</div>
      </div>
    </div>
  );
};

const Filters: FC = () => {
  const onlyOpen = useSearch((state) => state.onlyOpen);
  const onlyChanged = useSearch((state) => state.onlyChanged);
  const canSearchChanged = useSearch((state) => state.canSearchChanged);
  const useExcludeRules = useSearch((state) => state.useExcludeRules);
  const setOptions = useSearch((state) => state.setOptions);
  const search = useSearch((state) => state.search);

  const toggle = (options: Partial<SearchOptions>) => {
    setOptions(options);
    search('now');
  };

  return (
    <>
      <FilterField
        option="include"
        label={t.include}
        actions={
          <>
            {/* Without a repository to ask, the toggle is only there to be turned off */}
            {(canSearchChanged || onlyChanged) && (
              <IconButton
                icon={FileDiff}
                label={t.onlyChanged}
                active={onlyChanged}
                onClick={() => toggle({ onlyChanged: !onlyChanged })}
              />
            )}
            <IconButton
              icon={BookOpen}
              label={t.onlyOpen}
              active={onlyOpen}
              onClick={() => toggle({ onlyOpen: !onlyOpen })}
            />
          </>
        }
      />
      <FilterField
        option="exclude"
        label={t.exclude}
        actions={
          <IconButton
            icon={Settings}
            label={t.useExcludeRules}
            active={useExcludeRules}
            onClick={() => toggle({ useExcludeRules: !useExcludeRules })}
          />
        }
      />
    </>
  );
};

const Summary: FC = () => {
  const status = useSearch((state) => state.status);
  const error = useSearch((state) => state.error);
  const fileCount = useSearch((state) => state.files.length);
  const matchCount = useSearch((state) => countMatches(state.files));
  const limitHit = useSearch((state) => state.limitHit);
  const unread = useSearch((state) => state.unread);
  const replacing = useSearch((state) => state.replacing);
  const onlyOpen = useSearch((state) => state.onlyOpen);
  const onlyChanged = useSearch((state) => state.onlyChanged);

  if (replacing) {
    return <div className="fif-message">{t.replacing}</div>;
  }
  if (error !== null) {
    return <div className="fif-message fif:text-(--text-error)">{error}</div>;
  }
  if (status === 'idle') {
    return null;
  }
  return (
    <div className="fif-message">
      {fileCount > 0
        ? t.found({ matches: matchCount, files: fileCount, limitHit, unread })
        : status === 'searching'
          ? t.searching
          : // The toggles that narrow the search are out of sight while the details are
            t.notFound({ onlyOpen, onlyChanged, unread })}
    </div>
  );
};

const SearchPanel: FC = () => {
  const showReplace = useSearch((state) => state.showReplace);
  const showDetails = useSearch((state) => state.showDetails);
  const setOptions = useSearch((state) => state.setOptions);
  const files = useSearch((state) => state.files);
  const collapsed = useSearch((state) => state.collapsed);
  const asTree = useSearch((state) => state.asTree);

  const rows = buildRows(files, collapsed, asTree);

  return (
    <>
      <Toolbar
        hasResults={rows.length > 0}
        allCollapsed={rows.every((row) => row.kind !== 'match' && row.collapsed)}
      />
      <div className="fif:flex fif:flex-col fif:gap-2 fif:px-3">
        <div className="fif:flex fif:gap-1">
          <IconButton
            icon={showReplace ? ChevronDown : ChevronRight}
            label={t.toggleReplace}
            className="fif-replace-toggle"
            onClick={() => setOptions({ showReplace: !showReplace })}
          />
          <div className="fif:flex fif:min-w-0 fif:flex-1 fif:flex-col fif:gap-1">
            <SearchField />
            {showReplace && <ReplaceField />}
          </div>
        </div>
        <div className="fif:flex fif:justify-end">
          <IconButton
            icon={Ellipsis}
            label={t.toggleDetails}
            className="fif-details-toggle"
            active={showDetails}
            onClick={() => setOptions({ showDetails: !showDetails })}
          />
        </div>
        {showDetails && <Filters />}
      </div>
      <Summary />
      <ResultList rows={rows} />
    </>
  );
};

export default SearchPanel;
