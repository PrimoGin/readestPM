// readestPM: chapters of a streamed audiobook (an OPDS audio book, such as one
// from the Internet Archive) downloaded to listen without a connection.
//
// They land where the owner can reach them with a file manager, like the MP3
// exports: `Music/readestPM/Sách nói/<book>/001 - <chapter>.mp3`, or on the
// iPhone the same folders in the Files app (the app's Documents). A chapter
// is first fetched into the app's cache, then handed to the phone's media
// store, so a file in the folder is a finished chapter; its number at the
// start of its name says which. Downloads run one at a time, in the order
// asked, and only while the app is open: one cut short is asked for again.

import { useSyncExternalStore } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { downloadFile } from '@/libs/storage';
import type { AppService } from '@/types/system';
import { saveAudioToMusic } from '@/utils/bridge';

export interface OfflineState {
  /** Chapters (0-based track indexes) whose file is on this device. */
  done: ReadonlySet<number>;
  /** The chapter downloading now, and how far it has got (0–1, or null if unknown). */
  active: { index: number; progress: number | null } | null;
  /** Chapters waiting their turn. */
  queued: readonly number[];
}

interface MusicFile {
  id: number;
  name: string;
  book: string;
  size: number;
  /** The file's full path, given on iOS only. */
  path?: string;
}

interface Saved {
  id: number | null;
  name: string;
  path?: string;
}

interface Book {
  title: string;
  hrefs: string[];
  titles: string[];
  saved: Map<number, Saved>;
  state: OfflineState;
  cancelled: Set<number>;
  running: boolean;
}

/** Where every book's chapters go, under the phone's Music folder. */
export const OFFLINE_ROOT = 'readestPM/Sách nói';
/** The phone's own storage, where Music is. */
const PHONE_ROOT = '/storage/emulated/0/Music';
const CACHE_DIR = 'pm-audio';

const EMPTY: OfflineState = { done: new Set(), active: null, queued: [] };
const books = new Map<string, Book>();
const listeners = new Set<() => void>();

// A file or folder name the media store and file managers take as it is.
const safe = (text: string, max: number) =>
  text
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim() || '_';

/** The name of a book's own folder under OFFLINE_ROOT. */
export const offlineFolderName = (title: string) => safe(title, 80);

export const offlineFolder = (title: string) => `${OFFLINE_ROOT}/${offlineFolderName(title)}`;

const extension = (href: string) => {
  const found = href.replace(/[?#].*$/, '').match(/\.([a-z0-9]{1,5})$/i);
  return found ? found[1]!.toLowerCase() : 'mp3';
};

export const offlineName = (index: number, href: string, title = '') =>
  `${String(index + 1).padStart(3, '0')}${title ? ` - ${safe(title, 90)}` : ''}.${extension(href)}`;

/** The chapter a file in the book's folder holds, from the number its name starts with. */
export const chapterOfName = (name: string): number | null => {
  const found = name.match(/^(\d+)/);
  return found ? Number(found[1]) - 1 : null;
};

const entry = (hash: string): Book => {
  let book = books.get(hash);
  if (!book) {
    book = {
      title: '',
      hrefs: [],
      titles: [],
      saved: new Map(),
      state: EMPTY,
      cancelled: new Set(),
      running: false,
    };
    books.set(hash, book);
  }
  return book;
};

const update = (hash: string, next: Partial<OfflineState>) => {
  const book = entry(hash);
  book.state = { ...book.state, ...next };
  for (const listener of listeners) listener();
};

const listFolder = async (folder: string): Promise<MusicFile[]> =>
  (
    await invoke<{ files: MusicFile[] }>('plugin:native-bridge|list_music_files', {
      payload: { folder },
    })
  ).files;

/**
 * Finds the chapters already on this device. Call before the book plays, so
 * the player can take them from here.
 */
export const loadOffline = async (
  hash: string,
  title: string,
  tracks: { href: string; title?: string }[],
): Promise<ReadonlySet<number>> => {
  const book = entry(hash);
  book.title = title;
  book.hrefs = tracks.map((track) => track.href);
  book.titles = tracks.map((track) => track.title ?? '');
  book.saved = new Map();
  try {
    for (const file of await listFolder(offlineFolder(title))) {
      // Only the book's own folder, not one below it.
      if (file.book) continue;
      const index = chapterOfName(file.name);
      if (index !== null && index >= 0 && index < book.hrefs.length) {
        book.saved.set(index, { id: file.id, name: file.name, path: file.path });
      }
    }
  } catch (error) {
    console.warn('[pm-audio] could not list downloaded chapters', error);
  }
  update(hash, { done: new Set(book.saved.keys()) });
  return book.state.done;
};

/** What a book has downloaded: how many chapters, and how many bytes. */
export interface DownloadedBook {
  count: number;
  size: number;
}

/**
 * Every book with chapters on this device, by its folder's name
 * (offlineFolderName). One look at the media store for all of them.
 */
export const listDownloadedBooks = async (): Promise<Map<string, DownloadedBook>> => {
  const found = new Map<string, DownloadedBook>();
  for (const file of await listFolder(OFFLINE_ROOT)) {
    if (!file.book || file.book.includes('/') || chapterOfName(file.name) === null) continue;
    const before = found.get(file.book) ?? { count: 0, size: 0 };
    found.set(file.book, { count: before.count + 1, size: before.size + (file.size || 0) });
  }
  return found;
};

/** Looks the book's downloads up, unless that was done since the app started. */
export const ensureOffline = (
  hash: string,
  title: string,
  tracks: { href: string; title?: string }[],
) => {
  if (!books.has(hash)) void loadOffline(hash, title, tracks);
};

/** The chapter's file on this device, when it has been downloaded. */
export const offlinePath = (hash: string, index: number): string | null => {
  const book = books.get(hash);
  const saved = book?.saved.get(index);
  if (!book || !saved) return null;
  return saved.path ?? `${PHONE_ROOT}/${offlineFolder(book.title)}/${saved.name}`;
};

// Waits before fetching a chapter again after its connection dropped.
const RETRY_WAITS = [2000, 5000];

/**
 * Fetches one chapter's file. In a single stream: the downloader otherwise
 * asks for eight 1 MB pieces at once, and archive.org cuts some of them off
 * ("error decoding response body"), which failed the whole chapter. A drop
 * is tried again twice; a file the server refuses (4xx) is not.
 */
const fetchChapter = async (
  appService: AppService,
  dst: string,
  url: string,
  onProgress: (payload: { progress: number; total: number }) => void,
) => {
  for (let attempt = 0; ; attempt++) {
    try {
      await downloadFile({ appService, dst, cfp: '', url, singleThreaded: true, onProgress });
      return;
    } catch (error) {
      const wait = RETRY_WAITS[attempt];
      if (wait === undefined || /status code 4\d\d/.test(String(error))) throw error;
      console.warn('[pm-audio] chapter download dropped, trying again', error);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
};

const run = async (appService: AppService, hash: string) => {
  const book = entry(hash);
  if (book.running) return;
  book.running = true;
  try {
    while (book.state.queued.length > 0) {
      const [index, ...rest] = book.state.queued;
      const href = book.hrefs[index!];
      update(hash, { queued: rest, active: { index: index!, progress: null } });
      if (href === undefined) continue;
      const name = offlineName(index!, href, book.titles[index!]);
      const part = `${CACHE_DIR}/${hash}-${index! + 1}.part`;
      try {
        await appService.createDir(CACHE_DIR, 'Cache', true);
        const dst = await appService.resolveFilePath(part, 'Cache');
        await fetchChapter(appService, dst, href, ({ progress, total }) => {
          if (book.cancelled.has(index!)) return;
          update(hash, {
            active: { index: index!, progress: total > 0 ? Math.min(1, progress / total) : null },
          });
        });
        // The downloader cannot be stopped part-way: a chapter cancelled while
        // it ran is thrown away once it lands.
        if (!book.cancelled.has(index!)) {
          const saved = await saveAudioToMusic({
            srcPath: dst,
            fileName: name,
            folder: offlineFolder(book.title),
          });
          if (!saved.success) throw new Error(saved.error ?? 'not saved to Music');
          // The media store may rename a file whose name is taken: look it up.
          const found = (await listFolder(offlineFolder(book.title)).catch(() => [])).find(
            (file) => !file.book && chapterOfName(file.name) === index,
          );
          book.saved.set(
            index!,
            found ? { id: found.id, name: found.name, path: found.path } : { id: null, name },
          );
          update(hash, { done: new Set(book.saved.keys()) });
        }
      } catch (error) {
        console.warn('[pm-audio] chapter download failed', index, error);
        if (!book.cancelled.has(index!)) {
          update(hash, { active: null });
          throw error;
        }
      } finally {
        book.cancelled.delete(index!);
        await appService.deleteFile(part, 'Cache').catch(() => {});
      }
    }
  } finally {
    book.running = false;
    update(hash, { active: null });
  }
};

/**
 * Downloads these chapters, after any already waiting. Rejects when one
 * fails; the rest still waiting are dropped then, to be asked for again.
 */
export const downloadChapters = async (
  appService: AppService,
  hash: string,
  indexes: number[],
): Promise<void> => {
  const book = entry(hash);
  const { done, active, queued } = book.state;
  const wanted = indexes.filter(
    (i) => !done.has(i) && active?.index !== i && !queued.includes(i) && book.hrefs[i],
  );
  if (wanted.length === 0) return;
  update(hash, { queued: [...queued, ...wanted] });
  try {
    await run(appService, hash);
  } catch (error) {
    update(hash, { queued: [] });
    throw error;
  }
};

/** Stops a chapter's download, or takes it off the waiting list. */
export const cancelChapter = (hash: string, index: number) => {
  const book = entry(hash);
  if (book.state.active?.index === index) {
    book.cancelled.add(index);
    update(hash, { active: { index, progress: null } });
  }
  update(hash, { queued: book.state.queued.filter((i) => i !== index) });
};

/** Deletes a downloaded chapter: it streams again. */
export const removeChapter = async (hash: string, index: number) => {
  const book = entry(hash);
  const saved = book.saved.get(index);
  if (!saved) return;
  const id =
    saved.id ??
    (await listFolder(offlineFolder(book.title))).find((file) => file.name === saved.name)?.id;
  if (id !== undefined) {
    const { deleted } = await invoke<{ deleted: number; failed: number }>(
      'plugin:native-bridge|delete_music_files',
      { payload: { ids: [id] } },
    );
    if (!deleted) throw new Error('not deleted');
  }
  book.saved.delete(index);
  update(hash, { done: new Set(book.saved.keys()) });
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useOffline = (hash: string | null): OfflineState =>
  useSyncExternalStore(
    subscribe,
    () => (hash ? (books.get(hash)?.state ?? EMPTY) : EMPTY),
    () => EMPTY,
  );

/**
 * Forgets what is known of the downloads, as after the Storage page deleted
 * some; each book looks again when it next plays.
 */
export const resetOffline = () => {
  books.clear();
  for (const listener of listeners) listener();
};
