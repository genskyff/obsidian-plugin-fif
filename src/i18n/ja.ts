import type { Strings } from './en';

const num = (count: number) => count.toLocaleString();

const unreadNote = (unread: number) =>
  unread > 0 ? `${num(unread)} 個のファイルを読み込めませんでした。` : '';

const ja: Strings = {
  title: 'ファイル横断検索',
  openSearch: '検索を開く',
  openReplace: '検索と置換を開く',
  nextResult: '次の結果に移動',
  previousResult: '前の結果に移動',
  // Obsidian's own "Search in folder" reads フォルダ内を検索 in this language
  findInFolder: 'フォルダ内を横断検索',

  refresh: '最新の状態に更新',
  clearResults: '検索結果をクリア',
  viewAsList: 'リストで表示',
  viewAsTree: 'ツリーで表示',
  expandAll: 'すべて展開',
  collapseAll: 'すべて折りたたむ',

  search: '検索',
  replace: '置換',
  withHistory: (label) => `${label}（⇅ で履歴）`,
  matchCase: '大文字/小文字を区別',
  wholeWord: '単語単位で検索',
  useRegex: '正規表現を使用',
  preserveCase: '大文字/小文字を保持',
  replaceAll: 'すべて置換',
  toggleReplace: '置換欄を開閉',
  toggleDetails: '検索の詳細を開閉',
  include: '含めるファイル',
  exclude: '除外するファイル',
  patterns: '例: *.md, a/**/*.txt',
  onlyChanged: '変更のあるファイルのみ検索',
  onlyOpen: '開いているファイルのみ検索',
  useExcludeRules: '除外設定と ignore ファイルを使用',

  results: '検索結果',
  dismiss: '結果から外す',
  searching: '検索中…',
  replacing: '置換中…',
  found: ({ matches, files, limitHit, unread }) => {
    const note = unreadNote(unread);
    return limitHit
      ? `${num(files)} 個のファイルにある最初の ${num(matches)} 件のみ表示しています。残りを見るには、検索条件を絞り込んでください。${note}`
      : `${num(files)} 個のファイルに ${num(matches)} 件の結果${note && `。${note}`}`;
  },
  notFound: ({ onlyOpen, onlyChanged, unread }) => {
    const scope =
      onlyOpen && onlyChanged
        ? '開いていて変更のあるファイルには'
        : onlyOpen
          ? '開いているファイルには'
          : onlyChanged
            ? '変更のあるファイルには'
            : '';
    const note = unreadNote(unread);
    return `${scope}結果が見つかりません${note && `。${note}`}`;
  },

  confirmReplace: ({ occurrences, files, replacement, limitHit }) => {
    const scope = `${num(files)} 個のファイルで一致した ${num(occurrences)} か所`;
    return [
      replacement === ''
        ? `${scope}を削除しますか？`
        : `${scope}を「${replacement}」に置換しますか？`,
      'この操作を元に戻せるのは、エディタで開いているファイルだけです。',
      ...(limitHit
        ? ['検索が上限で止まったため、ほかにも一致箇所が残っている可能性があります。']
        : []),
    ].join('');
  },
  cancel: 'キャンセル',
  replaced: ({ occurrences, files, skipped, error }) =>
    [
      ...(occurrences > 0
        ? [`${num(files)} 個のファイルで ${num(occurrences)} か所を置換しました。`]
        : []),
      ...(skipped > 0
        ? [`検索後に変更された ${num(skipped)} 個のファイルはスキップしました。`]
        : []),
      ...(error === null ? [] : [`エラーが発生したため中断しました: ${error}`]),
    ].join(''),

  invalidRegex: (reason) => `正規表現が無効です: ${reason}`,
  unknownScope: (reason) => `検索対象のファイルを特定できません: ${reason}`,
  noRepository: 'Git がインストールされていないか、保管庫が Git リポジトリ内にありません。',
  unknown: '原因不明',
  cannotOpenHidden: 'このバージョンの Obsidian では隠しファイルを開けません。',

  settings: {
    searchOnEnter: {
      name: 'Enter キーでのみ検索',
      desc: '入力中には検索せず、Enter キーを押したときに検索します。',
    },
    alwaysIgnoreCase: {
      name: '常に大文字/小文字を区別しない',
      desc: '検索文字列に大文字が含まれていても、大文字/小文字を区別しません。',
    },
    hideLineNumbers: {
      name: '行番号を表示しない',
      desc: '各結果の行番号を表示しません。',
    },
    followObsidian: {
      name: 'Obsidian のファイル設定に従う',
      desc: '隠しファイルなど、Obsidian の検索で対象外になるファイルも除外します。',
    },
    exclude: {
      name: '除外ファイル',
      // The comma that separates the patterns is the half-width one
      desc: 'すべての検索で除外するパターンを、半角カンマ区切りで指定します。! で始めると例外になります。',
      placeholder: '例: *.log, !a.log',
    },
    maxResults: {
      name: '結果の上限',
      desc: '結果がこの件数に達すると検索を停止します。',
      invalid: '1 以上の整数を入力してください。',
    },
  },
};

export default ja;
