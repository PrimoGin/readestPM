import type { ChapterKeeper, NovelChapter, NovelCover } from './novelImport';
import type { NovelChapterLink, NovelToc } from './chapterList';

// Downloads that are not finished yet, kept on the phone with the chapters
// they already have.

export interface NovelJob {
  /** Also decides which book the chapters become. */
  id: string;
  toc: NovelToc;
  sourceUrl: string;
  renderChapters: boolean;
  /** The chapters to download, in order. */
  links: NovelChapterLink[];
  /** Set when the chapters go into a book that is on the shelf. */
  bookMetaHash?: string;
  /** Null for a drawn one; unknown in downloads from before covers were shown. */
  cover?: NovelCover | null;
  savedAt: number;
}

const DB_NAME = 'pmNovels';
const JOBS = 'jobs';
const CHAPTERS = 'chapters';

interface StoredChapter extends NovelChapter {
  job: string;
}

let database: Promise<IDBDatabase> | null = null;

const open = (): Promise<IDBDatabase> => {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(JOBS, { keyPath: 'id' });
      request.result
        .createObjectStore(CHAPTERS, { keyPath: ['job', 'url'] })
        .createIndex('job', 'job');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    database = null;
    throw error;
  });
  return database;
};

const run = async <T>(
  stores: string[],
  mode: IDBTransactionMode,
  work: (transaction: IDBTransaction) => IDBRequest<T> | void,
): Promise<T> => {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(stores, mode);
    const request = work(transaction);
    transaction.oncomplete = () => resolve(request?.result as T);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
};

/** Newest first, with how many chapters are here. Empty where nothing can be kept. */
export const listNovelJobs = async (): Promise<(NovelJob & { done: number })[]> => {
  try {
    const jobs = await run<NovelJob[]>([JOBS], 'readonly', (t) => t.objectStore(JOBS).getAll());
    const counted = await Promise.all(
      jobs.map(async (job) => ({
        ...job,
        done: await run<number>([CHAPTERS], 'readonly', (t) =>
          t.objectStore(CHAPTERS).index('job').count(job.id),
        ),
      })),
    );
    return counted.sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
};

export const saveNovelJob = async (job: NovelJob): Promise<void> => {
  try {
    await run([JOBS], 'readwrite', (t) => {
      t.objectStore(JOBS).put(job);
    });
  } catch (error) {
    console.warn('Could not keep the download', error);
  }
};

export const removeNovelJob = async (id: string): Promise<void> => {
  try {
    await run([JOBS, CHAPTERS], 'readwrite', (t) => {
      t.objectStore(JOBS).delete(id);
      const cursor = t.objectStore(CHAPTERS).index('job').openKeyCursor(IDBKeyRange.only(id));
      cursor.onsuccess = () => {
        if (!cursor.result) return;
        t.objectStore(CHAPTERS).delete(cursor.result.primaryKey);
        cursor.result.continue();
      };
    });
  } catch (error) {
    console.warn('Could not remove the download', error);
  }
};

/** The chapters of one download. Where they cannot be stored they are kept
 *  until the app closes, so a full disk does not end the download. */
export const chapterKeeper = (job: string): ChapterKeeper => {
  const unsaved = new Map<string, NovelChapter>();
  return {
    load: async () => {
      let stored: StoredChapter[] = [];
      try {
        stored = await run<StoredChapter[]>([CHAPTERS], 'readonly', (t) =>
          t.objectStore(CHAPTERS).index('job').getAll(job),
        );
      } catch {
        // Nothing is stored; what this page has is below.
      }
      return new Map([
        ...stored.map(({ job: _job, ...chapter }) => [chapter.url, chapter] as const),
        ...unsaved,
      ]);
    },
    keep: async (chapter) => {
      try {
        await run([CHAPTERS], 'readwrite', (t) => {
          t.objectStore(CHAPTERS).put({ ...chapter, job } satisfies StoredChapter);
        });
      } catch (error) {
        console.warn('Could not store a chapter', error);
        unsaved.set(chapter.url, chapter);
      }
    },
  };
};

/** The chapters that are here, up to the last one; gaps stay gaps. */
export const chaptersSoFar = (
  links: NovelChapterLink[],
  kept: Map<string, NovelChapter>,
): NovelChapter[] => {
  const last = links.findLastIndex(({ url }) => kept.get(url)?.html);
  return links
    .slice(0, last + 1)
    .map(
      (link) => kept.get(link.url) ?? { ...link, html: null, images: [], failure: 'unreachable' },
    );
};
