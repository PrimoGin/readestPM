import type { Book } from '@/types/book';
import type { AppService, BaseDir, FileItem } from '@/types/system';
import type { VieneuModel } from '@/services/tts/vieneu';
import type { ExportEntry } from './exportQueue';

// What the Storage page lists, in its order. The first four come back by
// themselves or were only ever leftovers, then audiobook chapters that download
// again; the last three are gone for good.
export const STORAGE_GROUPS = [
  'tts',
  'update',
  'temp',
  'exports',
  'chapters',
  'voices',
  'books',
  'music',
] as const;
export type StorageGroup = (typeof STORAGE_GROUPS)[number];
export const LASTING_GROUPS: ReadonlySet<StorageGroup> = new Set(['voices', 'books', 'music']);

// What a temporary item holds, for its name on the page.
export type TempKind = 'web' | 'covers' | 'translations' | 'other';

export interface StorageItem {
  key: string;
  group: StorageGroup;
  // A book's title, a voice model, an export's title, or a temporary kind.
  name: string;
  // Chapters of an export, MP3 files of a book.
  count?: number;
  // Null when it cannot be measured.
  bytes: number | null;
  ticked: boolean;
  // The book is open in the reader right now.
  inUse?: boolean;
  remove(): Promise<void>;
}

export interface MusicFile {
  id: number;
  name: string;
  book: string;
  size: number;
}

export interface StorageActions {
  removeTTS(hash: string): Promise<void>;
  removeEntry(path: string, base: BaseDir, isDir: boolean): Promise<void>;
  clearWebCache(): Promise<void>;
  removeExport(id: string): Promise<void>;
  removeVoice(model: VieneuModel): Promise<void>;
  removeBook(book: Book): Promise<void>;
  removeMusic(ids: number[]): Promise<{ deleted: number; failed: number }>;
}

export interface StorageSources {
  appService: AppService;
  books: Book[];
  // Books open in the reader.
  openHashes: ReadonlySet<string>;
  // Whether something is coming down into this entry of the cache right now.
  isBusy(name: string): boolean;
  voices: { model: VieneuModel; bytes: number }[];
  exports: ExportEntry[];
  listMusic(): Promise<MusicFile[]>;
  actions: StorageActions;
}

const TTS_DIR = 'tts-cache';
const COVERS_DIR = 'cover-thumbnails';
const STORE_COVERS_DIR = 'store-covers';
const TRANSLATIONS_DIR = 'book-translations';
// What the system's WebView keeps in the app's cache folder.
const WEB_DIRS = /^(WebView|org\.chromium.*|Code Cache|GPUCache|Crashpad|Default|HTTP Cache)$/i;

const relative = (path: string, under: string) => {
  let rel = path.replace(/\\/g, '/').replace(/^\/+/, '');
  if (under && rel.startsWith(`${under}/`)) rel = rel.slice(under.length + 1);
  return rel;
};

// Every file under a folder, with its size. By its full path, so the walk
// runs natively in one call: a base folder such as the cache is otherwise
// walked from here, a call for each folder and each file, which took the page
// many seconds over the thousands of files a WebView and Read Aloud keep.
const list = async (appService: AppService, path: string, base: BaseDir): Promise<FileItem[]> => {
  try {
    return await appService.readDirectory(await appService.resolveFilePath(path, base), 'None');
  } catch {
    try {
      return await appService.readDirectory(path, base);
    } catch {
      return [];
    }
  }
};

// Audiobook chapters downloaded to listen offline, in Music/readestPM/Sách nói.
export const CHAPTERS_FOLDER = 'Sách nói';

// The top-level entries of a folder, each with its size and whether it is a folder.
const topLevel = (files: FileItem[], under = '') => {
  const entries = new Map<string, { bytes: number; isDir: boolean }>();
  for (const file of files) {
    const rel = relative(file.path, under);
    if (!rel) continue;
    const [head, ...rest] = rel.split('/');
    const entry = entries.get(head!) ?? { bytes: 0, isDir: false };
    entry.bytes += file.size || 0;
    entry.isDir ||= rest.length > 0;
    entries.set(head!, entry);
  }
  return entries;
};

export const tempKindOf = (name: string): TempKind =>
  WEB_DIRS.test(name)
    ? 'web'
    : name === COVERS_DIR || name === STORE_COVERS_DIR
      ? 'covers'
      : name === TRANSLATIONS_DIR
        ? 'translations'
        : 'other';

export const scanStorage = async (sources: StorageSources): Promise<StorageItem[]> => {
  const { appService, books, openHashes, isBusy, actions } = sources;
  const items: StorageItem[] = [];
  const titleOf = new Map(books.map((book) => [book.hash, book.title]));

  const [cacheFiles, tempFiles, bookFiles, music] = await Promise.all([
    list(appService, '', 'Cache'),
    list(appService, '', 'Temp'),
    list(appService, '', 'Books'),
    sources.listMusic().catch(() => [] as MusicFile[]),
  ]);

  // Read Aloud audio, one item a book.
  const tts = topLevel(
    cacheFiles.filter((file) => relative(file.path, '').startsWith(`${TTS_DIR}/`)),
    TTS_DIR,
  );
  for (const [hash, { bytes }] of tts) {
    const inUse = openHashes.has(hash);
    items.push({
      key: `tts:${hash}`,
      group: 'tts',
      name: titleOf.get(hash) ?? '',
      bytes,
      ticked: !inUse,
      inUse,
      remove: () => actions.removeTTS(hash),
    });
  }

  // The rest of the cache: downloaded updates, then what only speeds things up.
  const temp = new Map<TempKind, { bytes: number; remove: (() => Promise<void>)[] }>();
  const addTemp = (kind: TempKind, bytes: number, remove: () => Promise<void>) => {
    const entry = temp.get(kind) ?? { bytes: 0, remove: [] };
    entry.bytes += bytes;
    entry.remove.push(remove);
    temp.set(kind, entry);
  };
  // Asked again on deleting: a download may have begun since the look.
  const removeIdle = async (name: string, base: BaseDir, isDir: boolean) => {
    if (!isBusy(name)) await actions.removeEntry(name, base, isDir);
  };
  for (const [name, { bytes, isDir }] of topLevel(cacheFiles)) {
    if (name === TTS_DIR || isBusy(name)) continue;
    if (!isDir && name.toLowerCase().endsWith('.apk')) {
      items.push({
        key: `update:${name}`,
        group: 'update',
        name,
        bytes,
        ticked: true,
        remove: () => removeIdle(name, 'Cache', false),
      });
      continue;
    }
    const kind = tempKindOf(name);
    addTemp(kind, bytes, () =>
      kind === 'web' ? actions.clearWebCache() : removeIdle(name, 'Cache', isDir),
    );
  }
  for (const [name, { bytes, isDir }] of topLevel(tempFiles)) {
    if (!isBusy(name)) addTemp('other', bytes, () => removeIdle(name, 'Temp', isDir));
  }
  // The web cache is cleared by the WebView itself, even when the folder can't be read.
  if (!temp.has('web')) addTemp('web', 0, () => actions.clearWebCache());
  for (const kind of ['web', 'covers', 'translations', 'other'] as TempKind[]) {
    const entry = temp.get(kind);
    if (!entry) continue;
    items.push({
      key: `temp:${kind}`,
      group: 'temp',
      name: kind,
      bytes: kind === 'web' && entry.bytes === 0 ? null : entry.bytes,
      ticked: true,
      remove: async () => {
        // A web cache shows once, though it may sit in several folders.
        for (const remove of kind === 'web' ? entry.remove.slice(0, 1) : entry.remove)
          await remove().catch(() => {});
      },
    });
  }

  for (const entry of sources.exports.filter(({ done }) => done)) {
    items.push({
      key: `exports:${entry.id}`,
      group: 'exports',
      name: entry.title,
      count: entry.chapters,
      bytes: null,
      ticked: true,
      remove: () => actions.removeExport(entry.id),
    });
  }

  for (const { model, bytes } of sources.voices) {
    items.push({
      key: `voices:${model}`,
      group: 'voices',
      name: model,
      bytes,
      ticked: false,
      remove: () => actions.removeVoice(model),
    });
  }

  const sizes = topLevel(bookFiles);
  for (const book of books) {
    if (book.deletedAt) continue;
    const bytes = sizes.get(book.hash)?.bytes ?? 0;
    if (!bytes) continue;
    items.push({
      key: `books:${book.hash}`,
      group: 'books',
      name: book.title,
      bytes,
      ticked: false,
      inUse: openHashes.has(book.hash),
      remove: () => actions.removeBook(book),
    });
  }

  const byBook = new Map<string, MusicFile[]>();
  for (const file of music) byBook.set(file.book, [...(byBook.get(file.book) ?? []), file]);
  for (const [book, files] of byBook) {
    const chapters = book.startsWith(`${CHAPTERS_FOLDER}/`);
    items.push({
      key: `${chapters ? 'chapters' : 'music'}:${book}`,
      group: chapters ? 'chapters' : 'music',
      name: chapters ? book.slice(CHAPTERS_FOLDER.length + 1) : book,
      count: files.length,
      bytes: files.reduce((sum, { size }) => sum + size, 0),
      ticked: false,
      remove: async () => {
        const { failed } = await actions.removeMusic(files.map(({ id }) => id));
        if (failed) throw new StorageRemoveError(failed);
      },
    });
  }

  return items;
};

// MP3 files the phone kept back, as ones saved before the app was reinstalled.
export class StorageRemoveError extends Error {
  constructor(readonly failed: number) {
    super(`${failed} files were not removed`);
  }
}

export const formatBytes = (bytes: number | null): string => {
  if (bytes === null) return '';
  if (bytes < 1_000_000) return `${Math.max(bytes / 1000, bytes ? 0.1 : 0).toFixed(1)} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
};
