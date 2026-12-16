import type { Book } from '@/types/book';

// What a book made from a web novel remembers, so that chapters published
// later can be added to it.

/** Marks such a book in its metadata, which the library knows without opening
 *  the file. */
export const NOVEL_SOURCE = 'urn:readestpm:novel:';
export const NOVEL_FILE = 'META-INF/readestpm-novel.json';

export interface NovelRecord {
  version: 1;
  /** The first page of the chapter list. */
  sourceUrl: string;
  renderChapters: boolean;
  removedLines: string[];
  chapters: { title: string; url: string; missing?: boolean }[];
}

/** The chapter list a book was made from. */
export const novelSourceOf = (book: Pick<Book, 'metadata'>): string | null => {
  const { source } = (book.metadata ?? {}) as { source?: unknown };
  const found = [source].flat().find((s) => typeof s === 'string' && s.startsWith(NOVEL_SOURCE));
  return found ? (found as string).slice(NOVEL_SOURCE.length) : null;
};
