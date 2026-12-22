// readestPM: what the "Mine" tab of the online audiobooks dialog lists
// (MyAudiobooks.tsx), worked out from the bookshelf and the downloads.

import { parseOpdsAudioFilePath } from '@/services/opds/audiobook';
import type { Book } from '@/types/book';
import { archiveIdOf } from './archive';
import { areChaptersOf, type DownloadedBook, hasOwnFolder, offlineFolderOf } from './audioOffline';

export interface ListeningBook {
  book: Book;
  id: string;
  /** Seconds listened, and the book's length. */
  position: number;
  duration: number;
  /** 0-based chapter playing, when every chapter's length is known. */
  chapter: number | null;
  chapters: number;
}

export interface DownloadedRow {
  book: Book;
  id: string;
  count: number;
  chapters: number;
  size: number;
}

/** The chapter a place in the book falls in, or null when a length is missing. */
export const chapterAt = (tracks: { duration?: number }[], position: number): number | null => {
  let start = 0;
  for (let i = 0; i < tracks.length; i++) {
    const length = tracks[i]!.duration;
    if (!length) return null;
    if (position < start + length) return i;
    start += length;
  }
  return tracks.length > 0 ? tracks.length - 1 : null;
};

const archiveBooks = (library: Book[]) =>
  library.flatMap((book) => {
    const id = archiveIdOf(book);
    const data = id ? parseOpdsAudioFilePath(book.filePath) : null;
    return id && data ? [{ book, id, data }] : [];
  });

/** archive.org books started and not finished, the most recently heard first. */
export const listeningNow = (library: Book[]): ListeningBook[] =>
  archiveBooks(library)
    .flatMap(({ book, id, data }) => {
      const position = book.progress?.[0] ?? 0;
      const duration = book.progress?.[1] || book.duration || 0;
      // A book saved at its end is finished (openOpdsAudiobook.ts).
      if (position <= 0 || duration <= 0 || position >= duration - 1) return [];
      return [
        {
          book,
          id,
          position,
          duration,
          chapter: chapterAt(data.tracks, position),
          chapters: data.tracks.length,
        },
      ];
    })
    .sort((a, b) => b.book.updatedAt - a.book.updatedAt);

/** archive.org books with chapters on this device, as the player names their folders. */
export const downloadedRows = (
  library: Book[],
  downloaded: ReadonlyMap<string, DownloadedBook>,
): DownloadedRow[] =>
  archiveBooks(library).flatMap(({ book, id, data }) => {
    const found = downloaded.get(offlineFolderOf(book.hash, data.title || book.title));
    // A folder of that name may be another upload's.
    return found && (hasOwnFolder(book.hash) || areChaptersOf(found.names, data.tracks))
      ? [{ book, id, count: found.count, chapters: data.tracks.length, size: found.size }]
      : [];
  });

export const megabytes = (bytes: number) =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`;
