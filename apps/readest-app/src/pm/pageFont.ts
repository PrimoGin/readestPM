import { useEffect, useState } from 'react';
import { create } from 'zustand';
import type { ViewSettings } from '@/types/book';
import { getBaseFontFamily } from '@/utils/style';

/**
 * The font the open page is set in, for lists shown next to it. A book may
 * name its own font over the reader's setting, so this asks its longest
 * paragraph; the setting follows for a font only the book itself carries.
 */
export const pageFontFamily = (docs: Document[], settings: ViewSettings): string => {
  const base = getBaseFontFamily(settings);
  let longest: Element | undefined;
  for (const doc of docs) {
    for (const p of doc.querySelectorAll('p')) {
      if ((p.textContent?.length ?? 0) > (longest?.textContent?.length ?? 0)) longest = p;
    }
  }
  const own = longest?.ownerDocument.defaultView?.getComputedStyle(longest).fontFamily;
  return own ? `${own}, ${base}` : base;
};

const KEY = 'pmPageFont';

// The last page's font, and the reader's setting it was seen under: after a
// change of the setting it says nothing any more.
interface Seen {
  family: string;
  setting: string;
}

const load = (): Seen | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Seen | null;
  } catch {
    return null;
  }
};

interface PageFontState {
  seen: Seen | null;
  see(docs: Document[], settings: ViewSettings): void;
}

export const usePageFont = create<PageFontState>((set, get) => ({
  seen: load(),
  see: (docs, settings) => {
    const seen = { family: pageFontFamily(docs, settings), setting: getBaseFontFamily(settings) };
    const before = get().seen;
    if (before?.family === seen.family && before.setting === seen.setting) return;
    localStorage.setItem(KEY, JSON.stringify(seen));
    set({ seen });
  },
}));

// Once the page has its styles.
const SETTLE_MS = 800;

/**
 * The font of the book's open page, for the chapter line above it: taken when
 * the chapter or the reader's setting changes, the setting meanwhile.
 */
export const useBookPageFont = (
  getDocs: () => Document[],
  settings: ViewSettings | undefined,
  section: string | undefined,
): string | undefined => {
  const [family, setFamily] = useState<string>();
  useEffect(() => {
    if (!settings?.defaultFont) return;
    const take = () => {
      const docs = getDocs();
      if (docs.length) setFamily(pageFontFamily(docs, settings));
    };
    take();
    const timer = setTimeout(take, SETTLE_MS);
    return () => clearTimeout(timer);
    // getDocs is read anew each time; a new function each render is no change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, section]);
  if (!settings?.defaultFont) return undefined;
  return family ?? getBaseFontFamily(settings);
};
