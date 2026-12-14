import type { Strings } from './en';

const num = (count: number) => count.toLocaleString();

const unreadNote = (unread: number) => (unread > 0 ? `有 ${num(unread)} 個檔案未能讀取。` : '');

// Obsidian has one Traditional Chinese. These texts are worded as in Hong Kong.
const zhTW: Strings = {
  title: '在檔案中尋找',
  openSearch: '開啟搜尋',
  openReplace: '開啟搜尋及取代',
  nextResult: '前往下一個結果',
  previousResult: '前往上一個結果',
  findInFolder: '在資料夾中尋找',

  refresh: '重新整理',
  clearResults: '清除搜尋結果',
  viewAsList: '以列表顯示',
  viewAsTree: '以樹狀顯示',
  expandAll: '全部展開',
  collapseAll: '全部摺疊',

  search: '搜尋',
  replace: '取代',
  withHistory: (label) => `${label}（⇅ 查看記錄）`,
  matchCase: '區分大小寫',
  wholeWord: '只限完整單字',
  useRegex: '使用正則表達式',
  preserveCase: '保留大小寫',
  replaceAll: '全部取代',
  toggleReplace: '顯示/隱藏取代欄位',
  toggleDetails: '顯示/隱藏搜尋詳細資料',
  include: '要包括的檔案',
  exclude: '要排除的檔案',
  patterns: '例如 *.md, a/**/*.txt',
  onlyChanged: '只在已更改的檔案中搜尋',
  onlyOpen: '只在已開啟的檔案中搜尋',
  useExcludeRules: '使用排除設定及忽略檔案',

  results: '搜尋結果',
  dismiss: '從結果中移除',
  searching: '正在搜尋…',
  replacing: '正在取代…',
  found: ({ matches, files, limitHit, unread }) => {
    const note = unreadNote(unread);
    return limitHit
      ? `只顯示 ${num(files)} 個檔案中的首 ${num(matches)} 個結果。收窄搜尋範圍即可查看其餘結果。${note}`
      : `在 ${num(files)} 個檔案中找到 ${num(matches)} 個結果${note && `。${note}`}`;
  },
  notFound: ({ onlyOpen, onlyChanged, unread }) => {
    const scope =
      onlyOpen && onlyChanged
        ? '在已開啟及已更改的檔案中'
        : onlyOpen
          ? '在已開啟的檔案中'
          : onlyChanged
            ? '在已更改的檔案中'
            : '';
    const note = unreadNote(unread);
    return `${scope}找不到任何結果${note && `。${note}`}`;
  },

  confirmReplace: ({ occurrences, files, replacement, limitHit }) => {
    const scope = `${num(files)} 個檔案中的 ${num(occurrences)} 個相符項目`;
    return [
      replacement === '' ? `要刪除 ${scope}嗎？` : `要將 ${scope}取代為「${replacement}」嗎？`,
      '只有已在編輯器開啟的檔案才可還原。',
      ...(limitHit ? ['搜尋在達到結果上限後已停止，因此可能仍有其他相符項目。'] : []),
    ].join('');
  },
  cancel: '取消',
  replaced: ({ occurrences, files, skipped, error }) =>
    [
      ...(occurrences > 0
        ? [`已取代 ${num(files)} 個檔案中的 ${num(occurrences)} 個相符項目。`]
        : []),
      ...(skipped > 0 ? [`已略過 ${num(skipped)} 個在搜尋後有更改的檔案。`] : []),
      ...(error === null ? [] : [`因發生錯誤而停止：${error}`]),
    ].join(''),

  invalidRegex: (reason) => `正則表達式無效：${reason}`,
  unknownScope: (reason) => `無法確定要搜尋的檔案：${reason}`,
  // Obsidian calls a vault 儲存庫 in most places, which is also the word for a repository
  noRepository: '未安裝 Git，或此保管庫不在 Git 儲存庫內。',
  unknown: '原因不明',
  cannotOpenHidden: '此版本的 Obsidian 無法開啟隱藏檔案。',

  settings: {
    searchOnEnter: {
      name: '只在按 Enter 鍵時搜尋',
      desc: '按 Enter 鍵才搜尋，輸入時不會搜尋。',
    },
    alwaysIgnoreCase: {
      name: '一律忽略大小寫',
      desc: '即使搜尋文字包括大寫字母，亦忽略大小寫。',
    },
    hideLineNumbers: {
      name: '隱藏行號',
      desc: '隱藏每個結果的行號。',
    },
    followObsidian: {
      name: '跟隨 Obsidian 的檔案設定',
      desc: '同時排除 Obsidian 搜尋不會包括的檔案，例如隱藏檔案。',
    },
    exclude: {
      name: '排除的檔案',
      // The comma that separates the patterns is the half-width one
      desc: '每次搜尋都排除的模式，以半形逗號分隔。以 ! 開頭的模式代表例外。',
      placeholder: '例如 *.log, !a.log',
    },
    maxResults: {
      name: '結果數量上限',
      desc: '結果達到此數量後即停止搜尋。',
      invalid: '請輸入大於零的整數。',
    },
  },
};

export default zhTW;
