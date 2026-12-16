import { useEffect, useMemo, useState } from 'react';
import type { BookDoc, TOCItem } from '@/libs/document';

// How long each chapter of the contents list is, counted while the list is
// open, and which chapters lie behind the reader.

// The offline voices say about this many Vietnamese words a minute.
const WORDS_PER_MINUTE = 205;

export interface Chapter {
  item: TOCItem;
  section: number;
  fragment: string | null;
  // Place after its last subchapter in the flat list.
  end: number;
}

export const listChapters = (
  toc: TOCItem[],
  locate: (href: string) => { section: number; fragment: string | null } | null,
): Chapter[] => {
  const chapters: Chapter[] = [];
  const visit = (items: TOCItem[], before: number): void => {
    for (const item of items) {
      // A heading without a page of its own starts where its first one does.
      const place = (item.href && locate(item.href)) || { section: before, fragment: null };
      const chapter: Chapter = { item, ...place, end: 0 };
      chapters.push(chapter);
      visit(item.subitems ?? [], place.section);
      chapter.end = chapters.length;
      before = chapters[chapters.length - 1]!.section;
    }
  };
  visit(toc, 0);
  return chapters;
};

export const countWords = (text: string) =>
  text.match(/\p{Script=Han}|[\p{L}\p{M}\p{N}]+/gu)?.length ?? 0;

// Words before the first of `fragments`, then from each to the next.
export const countSection = (doc: Document, fragments: (string | null)[]): number[] => {
  const root = doc.body ?? doc.documentElement;
  const text = root?.textContent ?? '';
  let last = 0;
  const starts = fragments.map((fragment) => {
    const target = fragment ? doc.getElementById(fragment) : null;
    if (target && root.contains(target)) {
      const before = doc.createRange();
      before.setStart(root, 0);
      before.setEndBefore(target);
      last = Math.max(last, before.toString().length);
    }
    return last;
  });
  return [0, ...starts].map((start, i) => countWords(text.slice(start, starts[i])));
};

export interface ChapterStat {
  // Null until its text is counted.
  words: number | null;
  read: boolean;
}

// `counted` holds countSection's result for each section done so far.
export const chapterStats = (
  chapters: Chapter[],
  counted: ReadonlyMap<number, number[]>,
  sectionCount: number,
  activeHref: string | null,
): Map<TOCItem, ChapterStat> => {
  // Words of each chapter without its subchapters, or NaN.
  const seen = new Map<number, number>();
  const own = chapters.map((chapter, i) => {
    const place = seen.get(chapter.section) ?? 0;
    seen.set(chapter.section, place + 1);
    const next = chapters[i + 1];
    let words = counted.get(chapter.section)?.[place + 1] ?? NaN;
    const until = next ? next.section : sectionCount - 1;
    for (let section = chapter.section + 1; section <= until; section++) {
      words += counted.get(section)?.[0] ?? NaN;
    }
    return words;
  });
  const active = chapters.findIndex(({ item }) => !!activeHref && item.href === activeHref);
  return new Map(
    chapters.map(({ item, end }, i) => {
      const words = own.slice(i, end).reduce((sum, n) => sum + n, 0);
      return [item, { words: Number.isNaN(words) ? null : words, read: end <= active }];
    }),
  );
};

export const listeningMinutes = (words: number, rate: number) =>
  Math.max(1, Math.round(words / WORDS_PER_MINUTE / (rate || 1)));

// Kept while the book is open.
const countedByBook = new WeakMap<BookDoc, Map<number, number[]>>();
const SHOW_EVERY_MS = 400;

export const useChapterStats = (
  bookDoc: BookDoc,
  toc: TOCItem[],
  activeHref: string | null,
  enabled: boolean,
): Map<TOCItem, ChapterStat> | null => {
  const [counted, setCounted] = useState<ReadonlyMap<number, number[]>>(
    () => countedByBook.get(bookDoc) ?? new Map(),
  );
  const sections = bookDoc.sections;
  const chapters = useMemo(() => {
    // Not every format splits its contents list's links.
    if (!enabled || !bookDoc.splitTOCHref) return [];
    const byId = new Map<string | number, number>();
    sections.forEach(({ id }, i) => byId.set(id, i));
    return listChapters(toc, (href) => {
      const [id, fragment] = bookDoc.splitTOCHref(href);
      const section = id === undefined ? undefined : byId.get(id);
      return section === undefined
        ? null
        : { section, fragment: typeof fragment === 'string' ? fragment : null };
    });
  }, [enabled, bookDoc, sections, toc]);

  useEffect(() => {
    if (!chapters.length) return;
    const all = countedByBook.get(bookDoc) ?? new Map<number, number[]>();
    countedByBook.set(bookDoc, all);
    const fragments = new Map<number, (string | null)[]>();
    for (const { section, fragment } of chapters) {
      fragments.set(section, [...(fragments.get(section) ?? []), fragment]);
    }
    // The chapters on screen first: the list opens at the current one.
    const here = chapters.find(({ item }) => item.href === activeHref)?.section ?? 0;
    const order = sections.map((_section, i) => (i + here) % sections.length);
    let stopped = false;
    void (async () => {
      let shown = Date.now();
      for (const section of order) {
        if (all.has(section)) continue;
        // Lets the list scroll between two sections.
        await new Promise((resolve) => setTimeout(resolve));
        if (stopped) return;
        try {
          const doc = await sections[section]!.createDocument();
          all.set(section, countSection(doc, fragments.get(section) ?? []));
        } catch (error) {
          console.warn('Could not count a section', section, error);
        }
        if (Date.now() - shown > SHOW_EVERY_MS) {
          shown = Date.now();
          if (!stopped) setCounted(new Map(all));
        }
      }
      if (!stopped) setCounted(new Map(all));
    })();
    return () => {
      stopped = true;
    };
    // Where the reader is decides only the order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookDoc, sections, chapters]);

  return useMemo(
    () => (chapters.length ? chapterStats(chapters, counted, sections.length, activeHref) : null),
    [chapters, counted, sections, activeHref],
  );
};
