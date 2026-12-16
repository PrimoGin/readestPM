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
