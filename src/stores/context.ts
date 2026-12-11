import { createContext, useContext } from 'react';
import { useStore } from 'zustand';

import type { SearchState, SearchStore } from './search';

export const SearchStoreContext = createContext<SearchStore | null>(null);

export const useSearchStore = () => useContext(SearchStoreContext)!;

/** Reads from the search store of the surrounding view */
export const useSearch = <T>(selector: (state: SearchState) => T) =>
  useStore(useSearchStore(), selector);
