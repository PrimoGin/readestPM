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
import { getCoverFilename } from '@/utils/book';
import { archiveIdOf, archiveMetadataUrl, parseArchiveBook } from './archive';
import { isWaveformPicture } from './archiveCover';

/** archive.org items whose cover has been looked at already. */
const DONE_KEY = 'pmArchiveCoversDone';
/** Those whose saved cover has been checked for the sound-wave drawing. */
const WAVES_KEY = 'pmArchiveWavesDone';
/** archive.org's thumbnails are 180 pixels wide; a bigger picture is the reader's own. */
const THUMBNAIL_SIDE = 200;

const readDone = (key = DONE_KEY): Set<string> => {
  try {
    const raw = localStorage.getItem(key);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
};

/** Records that the item's cover is the best there is, so it is not looked at again. */
export const markArchiveCoverDone = (id: string) => markDone(DONE_KEY, id);

const markDone = (key: string, id: string) => {
  const done = readDone(key);
  if (done.has(id)) return;
  done.add(id);
  try {
    localStorage.setItem(key, JSON.stringify([...done]));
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

// The shelf is read again here: it may have changed while a picture was looked at.
const setCover = async (
  appService: AppService,
  hash: string,
  cover: Pick<Book, 'coverHash' | 'coverImageUrl'>,
) => {
  const { library, setLibrary } = useLibraryStore.getState();
  const next = library.map((b) => (b.hash === hash ? { ...b, ...cover } : b));
  setLibrary(next);
  await appService.saveLibraryBooks(next);
};

/**
 * Up to 1.5.1 a book without a picture could be saved with archive.org's
 * sound-wave drawing as its cover. Such covers are taken off, once per book.
 */
export const dropWaveformCovers = async (appService: AppService): Promise<number> => {
  let dropped = 0;
  for (const { id, hash } of booksToRefresh(
    useLibraryStore.getState().library,
    readDone(WAVES_KEY),
  )) {
    const book = useLibraryStore.getState().library.find((b) => b.hash === hash);
    if (!book) continue;
    try {
      const file = getCoverFilename(book);
      if (await appService.exists(file, 'Books')) {
        const bytes = (await appService.readFile(file, 'Books', 'binary')) as ArrayBuffer;
        if (await isWaveformPicture(new Blob([bytes]), THUMBNAIL_SIDE)) {
          await appService.updateCoverImage(book, '_blank');
          await setCover(appService, hash, { coverHash: null, coverImageUrl: null });
          dropped++;
        }
      }
    } catch (error) {
      console.warn('[pm] saved cover not checked', error);
    }
    markDone(WAVES_KEY, id);
  }
  return dropped;
};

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
        const { coverHash, coverImageUrl } = copy;
        await setCover(appService, hash, { coverHash, coverImageUrl });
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
