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
