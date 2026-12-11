import { CaseSensitive, CaseUpper, Regex, ReplaceAll, WholeWord } from 'lucide-react';
import type { FC } from 'react';

import { useSearch } from '@/stores/context';

import Field from './Field';
import IconButton from './IconButton';

export const SearchField: FC = () => {
  const pattern = useSearch((state) => state.pattern);
  const matchCase = useSearch((state) => state.matchCase);
  const wholeWord = useSearch((state) => state.wholeWord);
  const isRegex = useSearch((state) => state.isRegex);
  const focusRequest = useSearch((state) => state.focusRequest);
  const history = useSearch((state) => state.history);
  const setOptions = useSearch((state) => state.setOptions);
  const search = useSearch((state) => state.search);

  return (
    <Field
      value={pattern}
      label="Search"
      focusRequest={focusRequest}
      history={history}
      onChange={(pattern, settled) => {
        setOptions({ pattern });
        if (settled) {
          search('typing');
        }
      }}
      onEnter={() => search('now')}
    >
      <IconButton
        icon={CaseSensitive}
        label="Match case"
        active={matchCase}
        onClick={() => {
          setOptions({ matchCase: !matchCase });
          search('now');
        }}
      />
      <IconButton
        icon={WholeWord}
        label="Match whole word"
        active={wholeWord}
        onClick={() => {
          setOptions({ wholeWord: !wholeWord });
          search('now');
        }}
      />
      <IconButton
        icon={Regex}
        label="Use regular expression"
        active={isRegex}
        onClick={() => {
          setOptions({ isRegex: !isRegex });
          search('now');
        }}
      />
    </Field>
  );
};

export const ReplaceField: FC = () => {
  const replacement = useSearch((state) => state.replacement);
  const preserveCase = useSearch((state) => state.preserveCase);
  // A list that is still filling up is no basis for replacing everything
  const canReplaceAll = useSearch(
    (state) => state.files.length > 0 && state.status !== 'searching' && !state.replacing,
  );
  const setOptions = useSearch((state) => state.setOptions);
  const search = useSearch((state) => state.search);
  const replace = useSearch((state) => state.replace);

  return (
    <Field
      value={replacement}
      label="Replace"
      onChange={(replacement) => setOptions({ replacement })}
      onEnter={() => search('now')}
    >
      <IconButton
        icon={CaseUpper}
        label="Preserve case"
        active={preserveCase}
        onClick={() => setOptions({ preserveCase: !preserveCase })}
      />
      <IconButton
        icon={ReplaceAll}
        label="Replace all"
        disabled={!canReplaceAll}
        onClick={() => void replace('all')}
      />
    </Field>
  );
};
