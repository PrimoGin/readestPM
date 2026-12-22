// readestPM: Internet Archive audiobooks put on the bookshelf before their
// covers came from the uploader's own picture (src/pm/archive.ts,
// `ArchiveBook.image`) kept archive.org's small thumbnail. Once each, quietly
// and one at a time after the bookshelf has loaded, they get the sharper
// cover. A book whose item has no picture of its own keeps what it has.

import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { isTauriAppPlatform } from '@/services/environment';
import { applyOPDSCover } from '@/services/opds/cover';
import { useLibraryStore } from '@/store/libraryStore';
import type { Book } from '@/types/book';
import type { AppService } from '@/types/system';
import { archiveIdOf, archiveMetadataUrl, parseArchiveBook } from './archive';

/** archive.org items whose cover has been looked at already. */
const DONE_KEY = 'pmArchiveCoversDone';

const readDone = (): Set<string> => {
  try {
    const raw = localStorage.getItem(DONE_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
};

/** Records that the item's cover is the best there is, so it is not looked at again. */
export const markArchiveCoverDone = (id: string) => {
  const done = readDone();
  if (done.has(id)) return;
  done.add(id);
  try {
    localStorage.setItem(DONE_KEY, JSON.stringify([...done]));
  } catch {
    // Not kept: the cover is looked at again next time, which does no harm.
  }
};

const getJson = async (url: string): Promise<unknown> => {
  const response = await (isTauriAppPlatform() ? tauriFetch : fetch)(url, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

/** The bookshelf's archive.org books whose cover has not been looked at. */
export const booksToRefresh = (library: Book[], done: ReadonlySet<string>) =>
  library.flatMap((book) => {
    const id = archiveIdOf(book);
    return id && !done.has(id) ? [{ id, hash: book.hash }] : [];
  });

let running = false;

/**
 * Gives each archive.org book its uploader's picture as its cover, if it has
 * one. Stops at the first failure to reach archive.org; the rest are tried at
 * the next start.
 */
export const refreshArchiveCovers = async (appService: AppService): Promise<number> => {
  if (running) return 0;
  running = true;
  let changed = 0;
  try {
    for (const { id, hash } of booksToRefresh(useLibraryStore.getState().library, readDone())) {
      const item = parseArchiveBook(id, await getJson(archiveMetadataUrl(id)));
      if (item.image) {
        const row = useLibraryStore.getState().library.find((b) => b.hash === hash);
        if (!row || row.deletedAt) continue;
        const copy: Book = { ...row };
        if (!(await applyOPDSCover({ appService, book: copy, coverUrl: item.image }))) continue;
        // Read the shelf again: it may have changed while the picture came.
        const { library, setLibrary } = useLibraryStore.getState();
        const next = library.map((b) =>
          b.hash === hash
            ? { ...b, coverHash: copy.coverHash, coverImageUrl: copy.coverImageUrl }
            : b,
        );
        setLibrary(next);
        await appService.saveLibraryBooks(next);
        changed++;
      }
      markArchiveCoverDone(id);
    }
  } catch (error) {
    console.warn('[pm] archive.org covers not refreshed', error);
  } finally {
    running = false;
  }
  return changed;
};
