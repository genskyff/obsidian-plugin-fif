export interface FileInfo {
  path: string;
  extension: string;
  size: number;
}

/** Larger files are skipped: they would be read into memory as a whole */
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Formats that are never text, so that they are not even read
const BINARY_EXTENSIONS = new Set(
  [
    ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'avif', 'ico', 'tif', 'tiff', 'heic', 'heif'],
    ['mp3', 'wav', 'm4a', 'ogg', 'flac', 'aac', 'opus', '3gp', 'wma', 'aiff'],
    ['mp4', 'mov', 'mkv', 'webm', 'avi', 'ogv', 'm4v', 'wmv', 'flv'],
    ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'epub', 'pages'],
    ['zip', 'gz', 'tgz', 'tar', '7z', 'rar', 'bz2', 'xz', 'zst', 'dmg', 'iso', 'jar'],
    ['woff', 'woff2', 'ttf', 'otf', 'eot'],
    ['exe', 'dll', 'so', 'dylib', 'bin', 'class', 'wasm', 'o', 'a', 'pyc'],
    ['sqlite', 'sqlite3', 'db', 'psd', 'ai', 'sketch', 'fig', 'blend'],
  ].flat(),
);

/** Whether Obsidian keeps the path out of the vault, because a part of it starts with a dot */
export const isHidden = (path: string) => path.split('/').some((name) => name.startsWith('.'));

/** The extension of a file as Obsidian tells it: a name that only starts with a dot has none */
export const extensionOf = (path: string) => {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot + 1);
};

export const isSearchable = ({ extension, size }: FileInfo) =>
  size <= MAX_FILE_SIZE && !BINARY_EXTENSIONS.has(extension.toLowerCase());

/** Binary content of an unknown format: text has no NUL character near its start */
export const looksBinary = (content: string) => {
  const nul = content.indexOf('\0');
  return nul !== -1 && nul < 8000;
};

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

// Names that the collator takes for the same, such as `a` and `A`, still have an order: the files
// of one folder must not end up among those of another
const compareNames = (a: string, b: string) =>
  collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);

/** Orders paths the way a tree lists them: in every folder its folders by name, then its files */
export const comparePaths = (a: string, b: string) => {
  const left = a.split('/');
  const right = b.split('/');
  const shared = Math.min(left.length, right.length);

  for (let i = 0; i < shared; i++) {
    const isFile = i === left.length - 1;
    if (isFile !== (i === right.length - 1)) {
      return isFile ? 1 : -1;
    }
    const order = compareNames(left[i]!, right[i]!);
    if (order !== 0) {
      return order;
    }
  }
  return 0;
};
