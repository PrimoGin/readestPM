// Lines a site adds to its chapters: its name, the translators, "next chapter".
// They are found by standing in the same place of many chapters.

export interface RepeatedLine {
  key: string;
  /** As it stands in the first chapter that has it. */
  text: string;
  /** Chapters with it. */
  count: number;
}

interface Line {
  text: string;
  nodes: ChildNode[];
}

const BLOCKS = 'p,div,li,blockquote,section,article,table,tr,td,h1,h2,h3,h4,h5,h6,center,pre';

const collapse = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim();

const exactKey = (text: string) => collapse(text).toLowerCase();
/** An ad's numbers differ from chapter to chapter: "Đọc chương 12 tại…". */
const adKey = (text: string) => exactKey(text).replace(/[0-9]+/g, '#');

/** The lines of a chapter: its innermost blocks, split at `<br>`. */
const linesOf = (root: Element): Line[] => {
  const lines: Line[] = [];
  const visit = (el: Element) => {
    let nodes: ChildNode[] = [];
    const finish = () => {
      const text = collapse(nodes.map((node) => node.textContent ?? '').join(''));
      if (text) lines.push({ text, nodes });
      nodes = [];
    };
    for (const node of [...el.childNodes]) {
      if (node.nodeType !== Node.ELEMENT_NODE) {
        nodes.push(node);
        continue;
      }
      const child = node as Element;
      if (child.tagName === 'BR') {
        finish();
      } else if (child.matches(BLOCKS) || child.querySelector(`br,${BLOCKS}`)) {
        finish();
        visit(child);
      } else {
        nodes.push(child);
      }
    }
    finish();
  };
  visit(root);
  return lines;
};

const bodyOf = (html: string) => new DOMParser().parseFromString(html, 'text/html').body;

const EDGE_LINES = 4;
const MAX_LINE = 240;
const AD =
  /https?:|www\.|\.(?:com|net|vn|org|info|me|xyz|io|cc|pro|top)\b|(?:đọc|xem) (?:truyện|tiếp|full|chương)|truy cập|nhóm dịch|dịch giả|người dịch|biên (?:tập|dịch)|converter?\b|nguồn\s*:|ủng hộ|đề cử|donate|facebook|fanpage|quảng cáo|chương (?:trước|sau|tiếp)|(?:previous|next) chapter|báo lỗi/i;

/**
 * Lines that look added by the site: at the edge of at least a third of the
 * chapters, or worded like an ad in several. Short exclamations and "***"
 * belong to the story and are left alone.
 */
export const findRepeatedLines = (chapters: string[]): RepeatedLine[] => {
  if (chapters.length < 3) return [];
  const found = new Map<string, { text: string; count: number; edge: number; ad: boolean }>();
  for (const html of chapters) {
    const body = bodyOf(html);
    body.querySelector('h1')?.remove();
    const lines = linesOf(body);
    const here = new Map<string, { text: string; edge: boolean }>();
    for (const [i, { text }] of lines.entries()) {
      if (text.length > MAX_LINE || !/\p{L}/u.test(text)) continue;
      const key = AD.test(text) ? adKey(text) : exactKey(text);
      const edge = i < EDGE_LINES || i >= lines.length - EDGE_LINES;
      const before = here.get(key);
      here.set(key, { text: before?.text ?? text, edge: edge || !!before?.edge });
    }
    for (const [key, { text, edge }] of here) {
      const line = found.get(key) ?? { text, count: 0, edge: 0, ad: AD.test(text) };
      line.count++;
      if (edge) line.edge++;
      found.set(key, line);
    }
  }
  const many = Math.max(3, Math.ceil(chapters.length / 3));
  // A single word of the site's menu, such as "Menu", stands on nearly every page.
  const nearlyAll = Math.max(3, Math.ceil(chapters.length * 0.8));
  const some = Math.max(3, Math.ceil(chapters.length / 50));
  return [...found]
    .filter(([key, { count, edge, ad }]) =>
      ad ? count >= some : edge >= (key.length >= 8 ? many : nearlyAll),
    )
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 40)
    .map(([key, { text, count }]) => ({ key, text, count }));
};

const drop = ({ nodes }: Line) => {
  const parent = nodes[0]?.parentElement;
  const after = nodes[nodes.length - 1]?.nextSibling;
  for (const node of nodes) node.remove();
  if (after?.nodeName === 'BR') after.remove();
  // An emptied block would leave a gap.
  let empty: Element | null = parent ?? null;
  while (
    empty &&
    empty.tagName !== 'BODY' &&
    !collapse(empty.textContent ?? '') &&
    !empty.querySelector('img,svg')
  ) {
    const above: Element | null = empty.parentElement;
    empty.remove();
    empty = above;
  }
};

/** A chapter without the given lines, which are keys from `findRepeatedLines`. */
export const removeLines = (html: string, keys: string[]): string => {
  if (!keys.length) return html;
  const unwanted = new Set(keys);
  const body = bodyOf(html);
  for (const line of linesOf(body)) {
    if (
      !line.nodes[0]?.parentElement?.closest('h1') &&
      (unwanted.has(exactKey(line.text)) || unwanted.has(adKey(line.text)))
    ) {
      drop(line);
    }
  }
  return body.innerHTML;
};

const CHAPTER_LABEL =
  /^(?:(?:chương|chuong|chapter|hồi|tiết|ch|c)\s*\.?\s*[0-9]+|第\s*\S+?\s*[章节節回])\s*[:：.\-–—]*\s*/i;

/** "C 32 : Giao Dịch" and "Chương 32: Giao dịch" are the same title. */
const bareTitle = (text: string) => {
  const title = collapse(text).toLowerCase();
  const number = title.match(/[0-9]+/)?.[0] ?? '';
  return { number, name: title.replace(CHAPTER_LABEL, '').replace(/[\s.:…]+$/, '') };
};

/** Takes the chapter's title off its first lines: it is the heading already,
 *  and a voice would read it twice. */
export const dropRepeatedTitle = (body: Element, title: string) => {
  const heading = bareTitle(title);
  for (const line of linesOf(body).slice(0, 2)) {
    const { number, name } = bareTitle(line.text);
    if (line.text.length <= MAX_LINE && number === heading.number && name === heading.name) {
      drop(line);
    }
  }
};
