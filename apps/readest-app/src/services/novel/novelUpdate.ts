import { buildEpub } from '@/services/send/conversion/buildEpub';
import type { EpubChapter, EpubImage } from '@/services/send/conversion/types';
import { configureZip } from '@/utils/zip';
import type { NovelChapterLink } from './chapterList';
import {
  chapterForBook,
  coverImage,
  type NovelBook,
  type NovelChapter,
  type NovelCover,
  uniqueImages,
} from './novelImport';
import { NOVEL_FILE, NOVEL_SOURCE, type NovelRecord } from './novelRecord';

// Adds chapters to a book made from a web novel. The chapters it has keep
// their files and their order, so places and notes in them stay valid.

const readEntries = async (file: Blob) => {
  await configureZip();
  const { BlobReader, ZipReader, TextWriter, Uint8ArrayWriter } = await import('@zip.js/zip.js');
  const reader = new ZipReader(new BlobReader(file));
  const entries = new Map((await reader.getEntries()).map((entry) => [entry.filename, entry]));
  const find = (path: string) => {
    const entry = entries.get(path);
    if (!entry || entry.directory) throw new Error(`The book has no ${path}`);
    return entry;
  };
  return {
    has: (path: string) => entries.has(path),
    text: (path: string) => find(path).getData(new TextWriter()),
    bytes: async (path: string): Promise<ArrayBuffer> =>
      new Uint8Array(await find(path).getData(new Uint8ArrayWriter())).buffer,
    close: () => reader.close(),
  };
};

/** What the book remembers of its source, and whether its cover was drawn for
 *  want of a picture; null for any other book. */
export const readNovelRecord = async (
  file: Blob,
): Promise<(NovelRecord & { drawnCover: boolean }) | null> => {
  const zip = await readEntries(file);
  try {
    if (!zip.has(NOVEL_FILE)) return null;
    const record = JSON.parse(await zip.text(NOVEL_FILE)) as NovelRecord;
    return { ...record, drawnCover: zip.has('OEBPS/cover.svg') };
  } finally {
    await zip.close();
  }
};

/** How many chapters of the book could not be downloaded. */
export const missingChapterCount = (record: Pick<NovelRecord, 'chapters'>): number =>
  record.chapters.filter(({ missing }) => missing).length;

export interface NovelNews {
  /** Published after the book's last chapter. */
  added: NovelChapterLink[];
  /** In the book, but could not be downloaded then. */
  missing: NovelChapterLink[];
}

const titleKey = (title: string) =>
  title.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * What the site has that the book does not. Null when the list has none of the
 * book's chapters: it is another story, or the site changed its addresses.
 */
export const findNews = (record: NovelRecord, list: NovelChapterLink[]): NovelNews | null => {
  const urls = new Set(record.chapters.map(({ url }) => url));
  const lastTitles = new Set(record.chapters.slice(-5).map(({ title }) => titleKey(title)));
  let last = list.findLastIndex(({ url }) => urls.has(url));
  if (last < 0) last = list.findLastIndex(({ title }) => lastTitles.has(titleKey(title)));
  if (last < 0) return null;
  return {
    added: list.slice(last + 1),
    missing: record.chapters
      .filter(({ missing }) => missing)
      .map(({ title, url }) => ({ title, url })),
  };
};

/** The book with `downloaded` in it: missing chapters in their place, new ones
 *  at the end. */
export const extendNovel = async (
  file: Blob,
  downloaded: NovelChapter[],
  {
    removedLines,
    translate,
    cover: newCover,
  }: {
    removedLines: string[];
    translate: (key: string) => string;
    /** Takes the place of the book's cover. */
    cover?: NovelCover | null;
  },
): Promise<NovelBook> => {
  const zip = await readEntries(file);
  try {
    const record = JSON.parse(await zip.text(NOVEL_FILE)) as NovelRecord;
    const opf = new DOMParser().parseFromString(await zip.text('content.opf'), 'application/xml');
    const field = (name: string) =>
      opf.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/', name)[0]?.textContent ?? '';

    const images: EpubImage[] = [];
    let cover: EpubImage | undefined;
    for (const item of opf.getElementsByTagName('item')) {
      const href = item.getAttribute('href') ?? '';
      const mime = item.getAttribute('media-type') ?? '';
      if (!mime.startsWith('image/') || !href.startsWith('OEBPS/')) continue;
      const image = { path: href.slice('OEBPS/'.length), bytes: await zip.bytes(href), mime };
      if (item.getAttribute('id') === 'cover-image') cover = image;
      else images.push(image);
    }

    if (newCover) cover = coverImage(newCover);

    const lines = [...new Set([...record.removedLines, ...removedLines])];
    const fresh = new Map(downloaded.map((chapter) => [chapter.url, chapter]));
    const chapters: EpubChapter[] = [];
    const listed: NovelRecord['chapters'] = [];
    for (const [i, known] of record.chapters.entries()) {
      const repaired = known.missing ? fresh.get(known.url) : undefined;
      fresh.delete(known.url);
      if (repaired?.html) {
        images.push(...repaired.images);
        chapters.push(chapterForBook({ ...repaired, title: known.title }, lines, translate));
        listed.push({ title: known.title, url: known.url });
      } else {
        const xhtml = await zip.text(`OEBPS/chapter${i + 1}.xhtml`);
        chapters.push({ title: known.title, html: '', xhtml });
        listed.push(known);
      }
    }
    for (const chapter of fresh.values()) {
      images.push(...chapter.images);
      chapters.push(chapterForBook(chapter, lines, translate));
      listed.push({
        title: chapter.title,
        url: chapter.url,
        ...(chapter.html === null && { missing: true }),
      });
    }

    const title = field('title');
    const author = field('creator');
    const next: NovelRecord = { ...record, removedLines: lines, chapters: listed };
    const blob = await buildEpub(
      chapters,
      {
        title,
        author,
        language: field('language'),
        identifier: field('identifier'),
        source: `${NOVEL_SOURCE}${record.sourceUrl}`,
      },
      uniqueImages(images),
      cover,
      [{ path: NOVEL_FILE, text: JSON.stringify(next) }],
    );
    return {
      file: new File([blob], 'novel.epub', { type: 'application/epub+zip' }),
      title,
      author,
      chapterCount: chapters.length,
      failures: listed.filter(({ missing }) => missing).length,
    };
  } finally {
    await zip.close();
  }
};
