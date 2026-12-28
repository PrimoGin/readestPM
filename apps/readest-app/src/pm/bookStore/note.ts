import type { Book, BookConfig } from '@/types/book';
import { buildRemotePayload, type RemoteBookConfig } from '@/services/sync/file/wire';
import type { StoreFile } from './place';

// The note kept beside each book: which file it is about, who read it last and
// how far, with bookmarks and highlights.
export interface StoreNote {
  v: 1;
  hash: string;
  metaHash?: string;
  // Below the store's folder.
  file: string;
  size?: number;
  title: string;
  author: string;
  // The phone that read it last, and its name for the reader.
  deviceId: string;
  device: string;
  progress?: [number, number];
  updatedAt: number;
  book: RemoteBookConfig;
}

// What the list shows, kept on the phone; the whole note is read when needed.
export type NoteSummary = Omit<StoreNote, 'v' | 'book' | 'deviceId'> & { stamp: string };

export const noteName = (hash: string) => `${hash}.json`;

export const buildNote = (
  book: Book,
  config: BookConfig,
  file: Pick<StoreFile, 'path' | 'size'>,
  device: { id: string; name: string },
): StoreNote => ({
  v: 1,
  hash: book.hash,
  metaHash: book.metaHash,
  file: file.path,
  size: file.size,
  title: book.title,
  author: book.author,
  deviceId: device.id,
  device: device.name,
  progress: config.progress ?? book.progress ?? undefined,
  updatedAt: config.updatedAt || 0,
  book: buildRemotePayload(book, config, device.id),
});

const isText = (value: unknown): value is string => typeof value === 'string';

/** Null for anything that is not a note: other files may lie there. */
export const parseNote = (text: string | null): StoreNote | null => {
  if (!text) return null;
  try {
    const note = JSON.parse(text) as StoreNote;
    if (note?.v !== 1 || !isText(note.hash) || !/^[\w-]+$/.test(note.hash)) return null;
    if (!isText(note.file) || !isText(note.title)) return null;
    if (!note.book || typeof note.book !== 'object' || typeof note.book.config !== 'object') {
      return null;
    }
    if (!Array.isArray(note.book.booknotes)) note.book.booknotes = [];
    // Only what a note is for: nothing else gets into the book's settings.
    const { progress, location, xpointer, updatedAt } = note.book.config ?? {};
    note.book.config = { progress, location, xpointer, updatedAt };
    if (!Array.isArray(note.progress) || note.progress.length !== 2) delete note.progress;
    return note;
  } catch {
    return null;
  }
};

export const summaryOf = (note: StoreNote, stamp: string): NoteSummary => ({
  hash: note.hash,
  metaHash: note.metaHash,
  file: note.file,
  size: note.size,
  title: note.title,
  author: note.author,
  device: note.device,
  progress: note.progress,
  updatedAt: note.updatedAt,
  stamp,
});
