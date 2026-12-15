import type { Strings } from './en';

const num = (count: number) => count.toLocaleString();

const unreadNote = (unread: number) => (unread > 0 ? `有 ${num(unread)} 個檔案無法讀取。` : '');

const zhTW: Strings = {
  title: '在檔案中尋找',
  openSearch: '開啟搜尋',
  openReplace: '開啟搜尋與取代',
  nextResult: '前往下一個結果',
  previousResult: '前往上一個結果',
  findInFolder: '在資料夾中尋找',

  refresh: '重新整理',
  clearResults: '清除搜尋結果',
  viewAsList: '以清單顯示',
  viewAsTree: '以樹狀顯示',
  expandAll: '全部展開',
  collapseAll: '全部摺疊',

  search: '搜尋',
  replace: '取代',
  withHistory: (label) => `${label}（⇅ 查看歷史）`,
  matchCase: '區分大小寫',
  wholeWord: '全字拼寫須相符',
  useRegex: '使用規則運算式',
  preserveCase: '保留大小寫',
  replaceAll: '全部取代',
  toggleReplace: '顯示/隱藏取代欄位',
  toggleDetails: '顯示/隱藏搜尋詳細資料',
  include: '包含的檔案',
  exclude: '排除的檔案',
  patterns: '例如 *.md, a/**/*.txt',
  onlyChanged: '只在已變更的檔案中搜尋',
  onlyOpen: '只在已開啟的檔案中搜尋',
  useExcludeRules: '使用排除設定與忽略檔案',

  results: '搜尋結果',
  dismiss: '從結果中移除',
  searching: '正在搜尋…',
  replacing: '正在取代…',
  found: ({ matches, files, limitHit, unread }) => {
    const counts = `${num(files)} 個檔案中有 ${num(matches)} 個結果`;
    const note = unreadNote(unread);
    return limitHit
      ? `${counts}。超出上限的結果不會顯示。${note}`
      : `${counts}${note && `。${note}`}`;
  },
  notFound: ({ onlyOpen, onlyChanged, unread }) => {
    const scope =
      onlyOpen && onlyChanged
        ? '在已開啟且已變更的檔案中'
        : onlyOpen
          ? '在已開啟的檔案中'
          : onlyChanged
            ? '在已變更的檔案中'
            : '';
    const note = unreadNote(unread);
    return `${scope}找不到任何結果${note && `。${note}`}`;
  },

  confirmReplace: ({ occurrences, files, replacement, limitHit }) => {
    const scope = `${num(files)} 個檔案中的 ${num(occurrences)} 個相符項目`;
    return [
      replacement === '' ? `要刪除 ${scope}嗎？` : `要將 ${scope}取代為「${replacement}」嗎？`,
      '只有在編輯器中開啟的檔案才能復原。',
      ...(limitHit ? ['搜尋已達上限，可能仍有其他相符項目。'] : []),
    ].join('');
  },
  delete: '刪除',
  cancel: '取消',
  replaced: ({ occurrences, files, skipped, error }) =>
    [
      ...(occurrences > 0
        ? [`已取代 ${num(files)} 個檔案中的 ${num(occurrences)} 個相符項目。`]
        : []),
      ...(skipped > 0 ? [`已略過 ${num(skipped)} 個搜尋後被修改的檔案。`] : []),
      ...(error === null ? [] : [`因發生錯誤而停止：${error}`]),
    ].join(''),

  invalidRegex: (reason) => `規則運算式無效：${reason}`,
  unknownScope: (reason) => `無法確定要搜尋的檔案：${reason}`,
  unknown: '原因不明',
  cannotOpenHidden: '此版本的 Obsidian 無法開啟隱藏檔案。',

  settings: {
    smartCase: {
      name: '智慧大小寫',
      desc: '搜尋文字包含大寫字母時區分大小寫。',
    },
    searchOnEnter: {
      name: '只在按 Enter 鍵時搜尋',
      desc: '按 Enter 鍵才搜尋，輸入時不會搜尋。',
    },
    hideLineNumbers: {
      name: '隱藏行號',
      desc: '隱藏每個結果的行號。',
    },
    followObsidian: {
      name: '跟隨 Obsidian 的檔案設定',
      desc: '同時排除 Obsidian 搜尋不會包含的檔案，例如隱藏檔案。',
    },
    exclude: {
      name: '排除的檔案',
      // The comma that separates the patterns is the half-width one
      desc: '預設排除的模式，以半形逗號分隔。以 ! 開頭代表例外。',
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
