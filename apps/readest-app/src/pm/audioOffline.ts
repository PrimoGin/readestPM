// readestPM: chapters of a streamed audiobook (an OPDS audio book, such as one
// from the Internet Archive) downloaded to listen without a connection.
//
// Each chapter's file lands in `Books/<hash>/pm-audio/<n>.<ext>`, written as
// `<n>.<ext>.part` and renamed when whole, so a file without `.part` is a
// finished chapter. Downloads run one at a time, in the order asked, and only
// while the app is open: one cut short is simply asked for again.

import { useSyncExternalStore } from 'react';
import { rename } from '@tauri-apps/plugin-fs';
import { downloadFile } from '@/libs/storage';
import type { AppService } from '@/types/system';

export interface OfflineState {
  /** Chapters (0-based track indexes) whose file is on this device. */
  done: ReadonlySet<number>;
  /** The chapter downloading now, and how far it has got (0–1, or null if unknown). */
  active: { index: number; progress: number | null } | null;
  /** Chapters waiting their turn. */
  queued: readonly number[];
}

interface Book {
  /** The book folder's absolute path, once looked up. */
  base: string | null;
  state: OfflineState;
  hrefs: string[];
  cancelled: Set<number>;
  running: boolean;
}

const EMPTY: OfflineState = { done: new Set(), active: null, queued: [] };
const books = new Map<string, Book>();
const listeners = new Set<() => void>();

export const offlineDir = (hash: string) => `${hash}/pm-audio`;

const extension = (href: string) => {
  const found = href.replace(/[?#].*$/, '').match(/\.([a-z0-9]{1,5})$/i);
  return found ? found[1]!.toLowerCase() : 'mp3';
};

export const offlineName = (index: number, href: string) => `${index + 1}.${extension(href)}`;

const entry = (hash: string): Book => {
  let book = books.get(hash);
  if (!book) {
    book = { base: null, state: EMPTY, hrefs: [], cancelled: new Set(), running: false };
    books.set(hash, book);
  }
  return book;
};

const update = (hash: string, next: Partial<OfflineState>) => {
  const book = entry(hash);
  book.state = { ...book.state, ...next };
  for (const listener of listeners) listener();
};

/**
 * Finds the chapters already on this device. Call before the book plays, so
 * the player can take them from here.
 */
export const loadOffline = async (
  appService: AppService,
  hash: string,
  hrefs: string[],
): Promise<ReadonlySet<number>> => {
  const book = entry(hash);
  book.hrefs = hrefs;
  const done = new Set<number>();
  try {
    book.base = await appService.resolveFilePath(offlineDir(hash), 'Books');
    if (await appService.exists(offlineDir(hash), 'Books')) {
      const names = new Set(
        (await appService.readDirectory(offlineDir(hash), 'Books')).map((file) =>
          file.path.replace(/^.*[\\/]/, ''),
        ),
      );
      hrefs.forEach((href, i) => {
        if (names.has(offlineName(i, href))) done.add(i);
      });
    }
  } catch (error) {
    console.warn('[pm-audio] could not list downloaded chapters', error);
  }
  update(hash, { done });
  return done;
};

/** The chapter's file on this device, when it has been downloaded. */
export const offlinePath = (hash: string, index: number): string | null => {
  const book = books.get(hash);
  if (!book?.base || !book.state.done.has(index)) return null;
  const href = book.hrefs[index];
  return href ? `${book.base}/${offlineName(index, href)}` : null;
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
      const path = `${offlineDir(hash)}/${offlineName(index!, href)}`;
      try {
        await appService.createDir(offlineDir(hash), 'Books', true);
        const dst = await appService.resolveFilePath(path, 'Books');
        await downloadFile({
          appService,
          dst: `${dst}.part`,
          cfp: '',
          url: href,
          onProgress: ({ progress, total }) => {
            if (book.cancelled.has(index!)) return;
            update(hash, {
              active: { index: index!, progress: total > 0 ? Math.min(1, progress / total) : null },
            });
          },
        });
        // The downloader cannot be stopped part-way: a chapter cancelled while
        // it ran is thrown away once it lands.
        if (book.cancelled.has(index!)) {
          await appService.deleteFile(`${path}.part`, 'Books').catch(() => {});
        } else {
          await rename(`${dst}.part`, dst);
          update(hash, { done: new Set([...book.state.done, index!]) });
        }
      } catch (error) {
        console.warn('[pm-audio] chapter download failed', index, error);
        await appService.deleteFile(`${path}.part`, 'Books').catch(() => {});
        if (!book.cancelled.has(index!)) {
          update(hash, { active: null });
          throw error;
        }
      } finally {
        book.cancelled.delete(index!);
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
export const removeChapter = async (appService: AppService, hash: string, index: number) => {
  const book = entry(hash);
  const href = book.hrefs[index];
  if (href === undefined) return;
  await appService.deleteFile(`${offlineDir(hash)}/${offlineName(index, href)}`, 'Books');
  const done = new Set(book.state.done);
  done.delete(index);
  update(hash, { done });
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

/** For tests: forgets every book. */
export const resetOffline = () => {
  books.clear();
};
