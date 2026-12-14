import { expect, test } from '@rstest/core';

import { setLanguage, t } from '.';

test('uses the texts of the language, and the English ones where it has none', () => {
  expect(t.search).toBe('Search');

  setLanguage('zh-TW');
  expect(t.search).toBe('搜尋');

  setLanguage('en-GB');
  expect(t.search).toBe('Search');
});
