import type { Strings } from './en';

const num = (count: number) => count.toLocaleString();

const unreadNote = (unread: number) => (unread > 0 ? `有 ${num(unread)} 个文件无法读取。` : '');

const zh: Strings = {
  title: '在文件中查找',
  openSearch: '打开搜索',
  openReplace: '打开搜索和替换',
  nextResult: '转到下一个结果',
  previousResult: '转到上一个结果',
  // Obsidian's own "Search in folder" reads 在文件夹中查找 in this language
  findInFolder: '在文件夹中查找和替换',

  refresh: '刷新',
  clearResults: '清除搜索结果',
  viewAsList: '以列表显示',
  viewAsTree: '以树形显示',
  expandAll: '全部展开',
  collapseAll: '全部折叠',

  search: '搜索',
  replace: '替换',
  withHistory: (label) => `${label}（⇅ 查看历史）`,
  matchCase: '区分大小写',
  wholeWord: '全字匹配',
  useRegex: '使用正则表达式',
  preserveCase: '保留大小写',
  replaceAll: '全部替换',
  toggleReplace: '显示/隐藏替换框',
  toggleDetails: '显示/隐藏搜索详情',
  include: '要包含的文件',
  exclude: '要排除的文件',
  patterns: '例如 *.md, a/**/*.txt',
  onlyChanged: '仅在有更改的文件中搜索',
  onlyOpen: '仅在打开的文件中搜索',
  useExcludeRules: '使用排除设置和忽略文件',

  results: '搜索结果',
  dismiss: '从结果中移除',
  searching: '正在搜索…',
  replacing: '正在替换…',
  found: ({ matches, files, limitHit, unread }) => {
    const note = unreadNote(unread);
    return limitHit
      ? `仅显示 ${num(files)} 个文件中的前 ${num(matches)} 个结果。缩小搜索范围可查看其余结果。${note}`
      : `在 ${num(files)} 个文件中找到 ${num(matches)} 个结果${note && `。${note}`}`;
  },
  notFound: ({ onlyOpen, onlyChanged, unread }) => {
    const scope =
      onlyOpen && onlyChanged
        ? '在打开且有更改的文件中'
        : onlyOpen
          ? '在打开的文件中'
          : onlyChanged
            ? '在有更改的文件中'
            : '';
    const note = unreadNote(unread);
    return `${scope}未找到结果${note && `。${note}`}`;
  },

  confirmReplace: ({ occurrences, files, replacement, limitHit }) => {
    const scope = `${num(files)} 个文件中的 ${num(occurrences)} 处匹配`;
    return [
      replacement === '' ? `要删除 ${scope}吗？` : `要将 ${scope}替换为“${replacement}”吗？`,
      '只有在编辑器中打开的文件才能通过撤销恢复。',
      ...(limitHit ? ['搜索达到结果上限后已停止，因此可能还有更多匹配。'] : []),
    ].join('');
  },
  cancel: '取消',
  replaced: ({ occurrences, files, skipped, error }) =>
    [
      ...(occurrences > 0 ? [`已替换 ${num(files)} 个文件中的 ${num(occurrences)} 处匹配。`] : []),
      ...(skipped > 0 ? [`已跳过 ${num(skipped)} 个在搜索后有更改的文件。`] : []),
      ...(error === null ? [] : [`因出错而停止：${error}`]),
    ].join(''),

  invalidRegex: (reason) => `正则表达式无效：${reason}`,
  unknownScope: (reason) => `无法确定要搜索的文件：${reason}`,
  // 仓库 is Obsidian's word for a vault, so the repository takes another one
  noRepository: '未安装 Git，或此仓库不在 Git 版本库中。',
  unknown: '原因不明',
  cannotOpenHidden: '此版本的 Obsidian 无法打开隐藏文件。',

  settings: {
    searchOnEnter: {
      name: '仅在按 Enter 时搜索',
      desc: '按 Enter 时才搜索，输入时不搜索。',
    },
    alwaysIgnoreCase: {
      name: '始终忽略大小写',
      desc: '即使搜索内容含有大写字母，也忽略大小写。',
    },
    hideLineNumbers: {
      name: '隐藏行号',
      desc: '隐藏每个结果的行号。',
    },
    followObsidian: {
      name: '遵循 Obsidian 的文件设置',
      desc: '同时排除 Obsidian 搜索不包含的文件，例如隐藏文件。',
    },
    exclude: {
      name: '排除的文件',
      // The comma that separates the patterns is the half-width one
      desc: '每次搜索都排除的模式，用半角逗号分隔。以 ! 开头的模式表示例外。',
      placeholder: '例如 *.log, !a.log',
    },
    maxResults: {
      name: '最大结果数',
      desc: '结果达到此数量后停止搜索。',
      invalid: '请输入大于零的整数。',
    },
  },
};

export default zh;
