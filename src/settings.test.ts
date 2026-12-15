import { expect, test } from '@rstest/core';

import { DEFAULT_SETTINGS, parseSettings } from './settings';

test('keeps the stored settings and fills in the missing ones', () => {
  expect(parseSettings({ smartCase: false, exclude: 'archive' })).toEqual({
    ...DEFAULT_SETTINGS,
    smartCase: false,
    exclude: 'archive',
  });
  expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
});

test('falls back to the default for a value that cannot be used', () => {
  expect(parseSettings({ searchOnEnter: 'yes', maxResults: 0 })).toEqual(DEFAULT_SETTINGS);
  expect(parseSettings({ maxResults: 1.5 })).toEqual(DEFAULT_SETTINGS);
});
