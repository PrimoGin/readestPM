/**
 * Heuristic chapter-list extraction for web-novel table-of-contents pages.
 *
 * Parses the RAW page HTML with `DOMParser` — a detached document has no
 * browsing context, so nothing executes or loads; we only read strings out of
 * it. (`sanitizeForParsing` is deliberately NOT used here: DOMPurify's
 * defaults strip every `<meta>` tag, and `og:novel:*` metadata is the best
 * title/author signal on most novel sites.) Everything extracted is either
 * XML-escaped by `buildEpub` or run through `sanitizeHtml` before it reaches
 * a rendered page.
 */

export interface NovelChapterLink {
  title: string;
  url: string;
}

export interface NovelToc {
  title: string;
  author: string;
  coverUrl: string | null;
  /** Other pictures that may be the cover, best first, `coverUrl` included. */
  coverUrls?: string[];
  chapters: NovelChapterLink[];
  /**
   * Fields that came from a page-level guess (the `<title>` tag, a site-wide
   * `meta[name=author]`) rather than real per-work metadata. A chapter-index
   * page is often just a list of links, so a chapter page may know better.
   */
  weak: { title: boolean; author: boolean };
  /** The list's first page, when it was fetched from one. */
  listUrl?: string;
}

export interface WorkMetadata {
  title: string | null;
  author: string | null;
}

/** Fewer links than this is not a chapter list. */
const MIN_CHAPTER_LINKS = 5;

/**
 * The chosen container must hold at least this fraction of all chapter-like
 * links on the page. "Latest chapters" sidebars (a handful of links) fail the
 * bar; the full list passes; when the full list is split across siblings the
 * common parent wins instead.
 */
const CONTAINER_COVERAGE = 0.8;

const CHAPTER_TEXT_PATTERNS = [
  // Traditional forms too (節, 話, 萬, 兩); some sites number chapters as 页/頁.
  /第\s*[0-9０-９零〇一二三四五六七八九十百千万萬两兩]+\s*[章节節回卷集部篇话話页頁]/,
  /\bchapter\s*[0-9]+/i,
  /\bch\.?\s*[0-9]+\b/i,
  /\bepisode\s*[0-9]+/i,
  /^[0-9]+\s*[、.．:：\-]/,
  // Vietnamese: "Chương 32", "Hồi 5", "C 32 : Giao Dịch".
  /(?:^|[\s\-–—:.([])(?:chương|chuong|hồi|tiết)\s*[0-9]+/i,
  /^c\s*\.?\s*[0-9]+\s*[:：.\-–]/i,
];

// Vietnamese letters may be typed as a base letter and its marks.
const isChapterText = (text: string): boolean => {
  const composed = text.normalize('NFC');
  return CHAPTER_TEXT_PATTERNS.some((p) => p.test(composed));
};

/** Collapse digit runs so `/book/1/482.html` and `/book/1/7.html` compare equal. */
const hrefTemplate = (url: URL): string => url.origin + url.pathname.replace(/[0-9]+/g, '#');

interface LinkEntry {
  el: Element;
  text: string;
  url: URL;
  template: string;
}

/**
 * An href that names the page's own host but drops the scheme
 * (`parahumans.wordpress.com/2013/11/19/interlude-end/`) reads as a path
 * relative to the page; the author meant the host, and the site redirects it
 * there, so read it as a link to the host.
 */
const withSchemeRestored = (href: string, pageHost: string): string =>
  pageHost && href.toLowerCase().startsWith(`${pageHost}/`) ? `//${href}` : href;

const hostnameOf = (pageUrl: string): string => {
  try {
    return new URL(pageUrl).hostname.toLowerCase();
  } catch {
    return '';
  }
};

const collectLinks = (doc: Document, pageUrl: string): LinkEntry[] => {
  const entries: LinkEntry[] = [];
  const pageHost = hostnameOf(pageUrl);
  for (const el of doc.querySelectorAll('a[href]')) {
    const href = el.getAttribute('href') || '';
    if (!href || href.startsWith('#')) continue;
    let url: URL;
    try {
      url = new URL(withSchemeRestored(href, pageHost), pageUrl);
    } catch {
      continue;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    entries.push({ el, text, url, template: hrefTemplate(url) });
  }
  return entries;
};

const majorityTemplate = (entries: LinkEntry[]): { template: string; count: number } | null => {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    counts.set(entry.template, (counts.get(entry.template) || 0) + 1);
  }
  let best: { template: string; count: number } | null = null;
  for (const [template, count] of counts) {
    if (!best || count > best.count) best = { template, count };
  }
  return best;
};

/**
 * A blog post's permalink: `/2025/03/14/epilogue-2/` (WordPress) or
 * `/2013/11/slug.html` (Blogger). Serials hosted on a blog give every chapter
 * one, and the slug is free text, so "Epilogue" or "E.1" shares neither a
 * numbered title nor an href template with the chapters around it. The slug
 * needs a non-digit, so a day archive (`/2025/03/14/`) isn't read as a post.
 */
const DATED_PERMALINK = /^\/[0-9]{4}\/[0-9]{2}\/(?:[0-9]{2}\/)?[^/]*[^/0-9][^/]*\/?$/;

/** A query makes it an action on the post (`?share=twitter`), not the post. */
const isDatedPost = (url: URL): boolean => !url.search && DATED_PERMALINK.test(url.pathname);

/**
 * The origin whose dated posts make up the chapter list, or null when the
 * chapters aren't blog posts. Needs `MIN_CHAPTER_LINKS` of them, so one dated
 * link on an ordinary novel site doesn't make every post on it a chapter.
 */
const datedPostOrigin = (chapters: LinkEntry[]): string | null => {
  const counts = new Map<string, number>();
  for (const { url } of chapters) {
    if (isDatedPost(url)) counts.set(url.origin, (counts.get(url.origin) || 0) + 1);
  }
  let best: string | null = null;
  let bestCount = MIN_CHAPTER_LINKS - 1;
  for (const [origin, count] of counts) {
    if (count > bestCount) {
      best = origin;
      bestCount = count;
    }
  }
  return best;
};

const elementDepth = (el: Element): number => {
  let depth = 0;
  for (let node = el.parentElement; node; node = node.parentElement) depth++;
  return depth;
};

/**
 * The deepest element containing at least `CONTAINER_COVERAGE` of the
 * chapter-like links — tight enough to exclude sidebars, wide enough to span
 * a list split across columns.
 */
const findChapterContainer = (candidates: LinkEntry[]): Element | null => {
  const counts = new Map<Element, number>();
  for (const { el } of candidates) {
    for (let node = el.parentElement; node; node = node.parentElement) {
      counts.set(node, (counts.get(node) || 0) + 1);
    }
  }
  const threshold = Math.max(MIN_CHAPTER_LINKS, Math.ceil(CONTAINER_COVERAGE * candidates.length));
  let container: Element | null = null;
  let containerDepth = -1;
  for (const [el, count] of counts) {
    if (count < threshold) continue;
    const depth = elementDepth(el);
    if (depth > containerDepth) {
      container = el;
      containerDepth = depth;
    }
  }
  return container;
};

const CN_DIGITS: Record<string, number> = {
  零: 0,
  〇: 0,
  一: 1,
  二: 2,
  两: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};
const CN_UNITS: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };

/** 第一百零一 → 101, 第一萬零二 → 10002. */
const parseChineseNumber = (numeral: string): number => {
  let total = 0;
  let section = 0;
  let digit = 0;
  for (const ch of numeral) {
    if (ch in CN_DIGITS) digit = CN_DIGITS[ch]!;
    else if (ch in CN_UNITS) {
      section += (digit || 1) * CN_UNITS[ch]!;
      digit = 0;
    } else if (ch === '万' || ch === '萬') {
      total += (section + digit) * 10000;
      section = 0;
      digit = 0;
    }
  }
  return total + section + digit;
};

/** Chapter number in the title (the last 第N, arabic or Chinese, so 第一卷
 *  第六章 reads 6), else the last digit run in the URL path — used only to
 *  detect newest-first ordering. `readPath: false` skips the URL fallback. */
const chapterNumber = (entry: LinkEntry, readPath = true): number | null => {
  // Full-width digits (第１２頁) read as ASCII.
  const text = entry.text.replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0));
  const numeral = [
    ...text.matchAll(/第\s*([0-9]+|[零〇一二三四五六七八九十百千万萬两兩]+)/g),
  ].pop()?.[1];
  if (numeral) return /^[0-9]/.test(numeral) ? parseInt(numeral, 10) : parseChineseNumber(numeral);
  const numbered =
    text.match(/(?:\bchapter|\bch\.?|\bepisode)\s*([0-9]+)/i) ||
    text.normalize('NFC').match(/(?:\bchương|\bchuong|\bhồi|\btiết|^c\s*\.?)\s*([0-9]+)/i) ||
    text.match(/^([0-9]+)\s*[、.．:：\-]/);
  if (numbered?.[1]) return parseInt(numbered[1], 10);
  if (!readPath) return null;
  const pathDigits = entry.url.pathname.match(/([0-9]+)(?=[^0-9]*$)/);
  return pathDigits?.[1] ? parseInt(pathDigits[1], 10) : null;
};

/**
 * Newest-first lists read backwards — reverse when numbers mostly descend.
 * `datedOnly` entries were admitted only as blog posts: the last digit run in
 * their URL is the day or a slug suffix (`/2013/11/19/interlude-end/`), not a
 * chapter number, so they vote only with a number in their title.
 */
const orderChapters = (entries: LinkEntry[], datedOnly: Set<LinkEntry>): LinkEntry[] => {
  let descending = 0;
  let ascending = 0;
  let prev: number | null = null;
  for (const entry of entries) {
    const num = chapterNumber(entry, !datedOnly.has(entry));
    if (num !== null && prev !== null) {
      if (num < prev) descending++;
      else if (num > prev) ascending++;
    }
    if (num !== null) prev = num;
  }
  return descending > ascending ? entries.slice().reverse() : entries;
};

const metaContent = (doc: Document, selectors: string[]): string | null => {
  for (const selector of selectors) {
    const content = doc.querySelector(selector)?.getAttribute('content')?.trim();
    if (content) return content;
  }
  return null;
};

/** "斗破苍穹最新章节_笔趣阁" → "斗破苍穹"; "Title - Read Online" → "Title". */
const cleanTitleTag = (raw: string): string => {
  const first = raw.split(/\s*[|_｜]\s*|\s+[-–—]\s+/)[0]?.trim() || raw.trim();
  const work = first.normalize('NFC').replace(/^đọc truyện(?: online)?\s+/i, '');
  return work.replace(/(最新章节列表|最新章节|章节列表|章节目录|全文阅读|无弹窗)+$/, '').trim();
};

/** Meta tags that name the work itself, as opposed to the page or the site. */
const WORK_TITLE_META = [
  'meta[property="og:novel:book_name"]',
  'meta[property="og:title"]',
  'meta[name="twitter:title"]',
];
const WORK_AUTHOR_META = ['meta[property="og:novel:author"]', 'meta[property="books:author"]'];

/** Labels a novel site uses to introduce the writer's name. */
const AUTHOR_LABEL = /(?:作者|著者)\s*[:：]\s*/;
/**
 * Field labels that sit right after the byline on the same line. The flattened
 * text runs them into the name with no separator at all — "作者：五月不行"
 * immediately followed by "日期：2026-08-24" — and no generic rule can tell
 * where such a name ends, so the labels worth cutting at are named here.
 */
const NEXT_FIELD_LABEL = /(?:日期|时间|更新|状态|字数|分类|类别|类型|标签|来源|最新)\s*[:：]/;
/** Trim a byline candidate down to the name. A byline name runs up to the
 *  first separator — whitespace included, since the rest of the line is other
 *  fields, not more name. */
const cleanAuthorName = (raw: string): string => {
  const field = raw.trim().split(/[\s，,。；;、|/]/)[0] ?? '';
  return (field.split(NEXT_FIELD_LABEL)[0] ?? '').slice(0, 32);
};

/**
 * The writer's name from an on-page byline. Walks text nodes instead of
 * matching the flattened `body.textContent`, so the name can be read out of the
 * link that usually wraps it (`作者：<a>NAME</a></span>日期：…`) without the
 * neighbouring field bleeding into it.
 */
// A Vietnamese name has spaces: it ends at a separator or at the next field.
const VI_AUTHOR_LABEL = /tác giả\s*[:：]\s*/i;
const VI_NEXT_FIELD =
  /(?:thể loại|trạng thái|tình trạng|nguồn|số chương|cập nhật|lượt|dịch giả|nhóm dịch|đánh giá)/i;
const cleanVietnameseName = (raw: string): string =>
  (raw.normalize('NFC').split(/[,;|/\n]/)[0] ?? '').split(VI_NEXT_FIELD)[0]!.trim().slice(0, 60);

const bylineAuthor = (doc: Document): string | null => {
  const body = doc.body;
  if (!body) return null;
  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = (node.textContent || '').normalize('NFC');
    const vietnamese = text.match(VI_AUTHOR_LABEL);
    const label = vietnamese ?? text.match(AUTHOR_LABEL);
    if (label?.index === undefined) continue;
    const clean = vietnamese ? cleanVietnameseName : cleanAuthorName;
    let name = clean(text.slice(label.index + label[0].length).trimStart());
    if (!name) {
      // The label can end its own node, with the name in a following one, and
      // markup indentation often puts whitespace nodes in between. Only the
      // first non-blank node can be the name: anything past it is the next
      // field, so an empty byline must not reach for the date or a chapter.
      for (let ahead = walker.nextNode(); ahead; ahead = walker.nextNode()) {
        const candidate = (ahead.textContent || '').trim();
        if (!candidate) continue;
        name = clean(candidate);
        break;
      }
    }
    if (name) return name;
  }
  return null;
};

const extractMetadata = (
  doc: Document,
  pageUrl: string,
): { title: string; author: string; coverUrl: string | null; weak: NovelToc['weak'] } => {
  const workTitle = metaContent(doc, WORK_TITLE_META);
  const title =
    workTitle ||
    cleanTitleTag(doc.querySelector('title')?.textContent || '') ||
    new URL(pageUrl).hostname;

  // `meta[name=author]` is routinely set site-wide (to the operator, not the
  // writer), so it counts as a guess rather than work metadata.
  const workAuthor = metaContent(doc, WORK_AUTHOR_META);
  const author = workAuthor || metaContent(doc, ['meta[name="author"]']) || bylineAuthor(doc) || '';

  const rawCover = metaContent(doc, ['meta[property="og:image"]']);
  let coverUrl: string | null = null;
  if (rawCover) {
    try {
      const resolved = new URL(rawCover, pageUrl);
      if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
        coverUrl = resolved.href;
      }
    } catch {
      /* unparseable cover URL — cover is optional */
    }
  }
  return { title, author, coverUrl, weak: { title: !workTitle, author: !workAuthor } };
};

/** Headings a chapter page uses for the work title and the writer's byline. */
const WORK_TITLE_HEADINGS = ['h1[class*="title"]', 'h2[class*="title"]'];
const WORK_AUTHOR_HEADINGS = ['[class*="byline"]', '[rel="author"]', '[class*="author"]'];

const headingText = (doc: Document, selectors: string[]): string | null => {
  for (const selector of selectors) {
    const text = doc.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    // A heading naming the chapter ("Chapter 7") describes this page, not the
    // work — the same test that recognizes chapter links recognizes it here.
    if (text && !isChapterText(text)) return text;
  }
  return null;
};

/**
 * Work title and author as advertised by a single chapter page. Chapter pages
 * usually carry the real per-work metadata even when the chapter-index page is
 * nothing but a list of links, so this backfills what the index couldn't say.
 * Returns `null` per field when the page offers no better answer than the
 * index already had — notably the site-wide `meta[name=author]`, which is
 * deliberately not consulted here.
 */
export function parseWorkMetadata(html: string, _pageUrl?: string): WorkMetadata {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const titleTag = cleanTitleTag(doc.querySelector('title')?.textContent || '');
  return {
    title:
      metaContent(doc, WORK_TITLE_META) ||
      headingText(doc, WORK_TITLE_HEADINGS) ||
      (titleTag && !isChapterText(titleTag) ? titleTag : null) ||
      null,
    author:
      metaContent(doc, WORK_AUTHOR_META) ||
      headingText(doc, WORK_AUTHOR_HEADINGS)?.replace(/^by\s+/i, '') ||
      null,
  };
}

/** The numbered pages a long chapter list is split into. */
export interface ListPager {
  /** Address of page n: `prefix + n + suffix`. */
  prefix: string;
  suffix: string;
  current: number;
  /** The highest page linked so far; some sites only link the next few. */
  last: number;
  firstUrl: string;
}

const pageAddress = (url: URL) => `${url.origin}${url.pathname}${url.search}`;

const LAST_NUMBER = /^(.*?)([0-9]+)([^0-9]*)$/;

/** `/tien-nghich/` and `/tien-nghich.html` both name the list `/tien-nghich`. */
const listSlug = (pathname: string) => pathname.replace(/\/+$/, '').replace(/\.[a-z]+$/i, '');

const pageNumberIn = (url: URL, { prefix, suffix }: Pick<ListPager, 'prefix' | 'suffix'>) => {
  const address = pageAddress(url);
  if (!address.startsWith(prefix) || !address.endsWith(suffix)) return null;
  const middle = address.slice(prefix.length, address.length - suffix.length);
  return /^[0-9]{1,4}$/.test(middle) ? parseInt(middle, 10) : null;
};

/**
 * Page links are named by a number that is also the last number of their
 * address (`2` → `/tien-nghich/trang-2/`, `?page=2`), and belong to the page
 * they are on.
 */
const findPager = (links: LinkEntry[], pageUrl: string): ListPager | null => {
  const here = new URL(pageUrl);
  const slug = `${here.origin}${listSlug(here.pathname)}`;
  const counts = new Map<string, { prefix: string; suffix: string; count: number }>();
  for (const { text, url } of links) {
    const named = text.match(/^(?:trang\s*|page\s*)?([0-9]{1,4})$/i);
    const parts = pageAddress(url).match(LAST_NUMBER);
    if (!named || !parts || parseInt(parts[2]!, 10) !== parseInt(named[1]!, 10)) continue;
    const shape = { prefix: parts[1]!, suffix: parts[3]! };
    const samePage = url.origin === here.origin && url.pathname === here.pathname;
    if (!samePage && pageNumberIn(here, shape) === null && !shape.prefix.startsWith(slug)) continue;
    const key = `${shape.prefix}#${shape.suffix}`;
    const found = counts.get(key);
    if (found) found.count++;
    else counts.set(key, { ...shape, count: 1 });
  }
  const best = [...counts.values()].sort((a, b) => b.count - a.count)[0];
  if (!best) return null;
  const pages = links.flatMap(({ url }) => pageNumberIn(url, best) ?? []);
  const current = pageNumberIn(here, best) ?? 1;
  const first = links.find(({ text }) => /^(?:trang\s*|page\s*)?1$/i.test(text));
  return {
    prefix: best.prefix,
    suffix: best.suffix,
    current,
    last: Math.max(current, ...pages),
    firstUrl: current === 1 ? pageUrl : (first?.url.href ?? `${best.prefix}1${best.suffix}`),
  };
};

const NEXT_PAGE_TEXT =
  /^(?:trang sau|trang tiếp(?: theo)?|trang kế(?: tiếp)?|sau|tiếp|next(?: page)?|下一页|下一頁|下页)?\s*[›>→»]*$/i;

/** The next page of a list whose pages are not numbered. */
const findNextPage = (doc: Document, pageUrl: string): string | null => {
  const here = new URL(pageUrl);
  const marked = [...doc.querySelectorAll('link[rel~="next"], a[rel~="next"]')];
  const named = [...doc.querySelectorAll('a[href]')].filter((el) => {
    const text = (el.textContent || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    return text !== '' && text !== '»' && NEXT_PAGE_TEXT.test(text);
  });
  for (const el of [...marked, ...named]) {
    const href = el.getAttribute('href');
    if (!href || href.startsWith('#')) continue;
    try {
      const url = new URL(href, pageUrl);
      url.hash = '';
      if (url.origin === here.origin && pageAddress(url) !== pageAddress(here)) return url.href;
    } catch {
      /* not an address */
    }
  }
  return null;
};

/** Where the chapters stand on one page, to find them on the next ones. */
interface ListShape {
  container: string;
  template: string | undefined;
}

/** One page of a chapter list, in the page's own order. */
export interface ChapterListPage {
  doc: Document;
  entries: LinkEntry[];
  datedOnly: Set<LinkEntry>;
  shape: ListShape;
  pager: ListPager | null;
  nextUrl: string | null;
}

const elementPath = (el: Element): string => {
  const path: string[] = [];
  for (let node: Element | null = el; node; node = node.parentElement) {
    const classes = [...node.classList].filter((name) => !/[0-9]/.test(name)).sort();
    path.unshift([node.tagName, node.id && `#${node.id}`, ...classes].filter(Boolean).join('.'));
  }
  return path.join('>');
};

const uniqueEntries = (entries: LinkEntry[]): LinkEntry[] => {
  const seen = new Set<string>();
  return entries.filter(({ url }) => !seen.has(url.href) && !!seen.add(url.href));
};

const readChapters = (
  links: LinkEntry[],
): Pick<ChapterListPage, 'entries' | 'datedOnly' | 'shape'> | null => {
  // Chapter-like links: recognizable chapter titles, or — when titles carry
  // no numbers ("Prologue", "The End") — the page's dominant href template.
  let candidates = links.filter((entry) => isChapterText(entry.text));
  if (candidates.length < MIN_CHAPTER_LINKS) {
    const majority = majorityTemplate(links);
    if (!majority || majority.count < MIN_CHAPTER_LINKS) return null;
    candidates = links.filter((entry) => entry.template === majority.template);
  }

  const container = findChapterContainer(candidates);
  if (!container) return null;

  // Keep the container's chapter-like links in document order; also admit
  // same-template links whose titles didn't match (a "Prologue" row inside a
  // numbered list), and, when the chapters are posts on a blog, the other
  // posts the list links to (an "Epilogue" whose slug matches no template).
  // Dedup by URL — many lists repeat entries.
  const candidateSet = new Set(candidates);
  const template = majorityTemplate(candidates)?.template;
  const blogOrigin = datedPostOrigin(candidates.filter((entry) => container.contains(entry.el)));
  const seen = new Set<string>();
  const contained: LinkEntry[] = [];
  const datedOnly = new Set<LinkEntry>();
  for (const entry of links) {
    if (!container.contains(entry.el)) continue;
    const matched = candidateSet.has(entry) || entry.template === template;
    const blogPost = entry.url.origin === blogOrigin && isDatedPost(entry.url);
    if (!matched && !blogPost) continue;
    if (seen.has(entry.url.href)) continue;
    seen.add(entry.url.href);
    contained.push(entry);
    if (!matched) datedOnly.add(entry);
  }
  if (contained.length < MIN_CHAPTER_LINKS) return null;
  return {
    entries: contained,
    datedOnly,
    shape: { container: elementPath(container), template },
  };
};

/**
 * Read one page of a chapter list. `shape` comes from the first page: later
 * pages are read from the same place, so a last page with two chapters left is
 * still read, and its "latest chapters" box is not.
 */
export function parseChapterListPage(
  html: string,
  pageUrl: string,
  shape?: ListShape,
): ChapterListPage | null {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const all = collectLinks(doc, pageUrl);
  let pager = findPager(all, pageUrl);
  const chapterLinks = pager
    ? all.filter(({ url, text }) => pageNumberIn(url, pager!) === null || isChapterText(text))
    : all;

  if (shape) {
    const isChapter = ({ text, template }: LinkEntry) =>
      isChapterText(text) || template === shape.template;
    let entries: LinkEntry[] = [];
    const tag = shape.container.split('>').pop()!.split('.')[0]!;
    for (const el of doc.querySelectorAll(tag)) {
      if (elementPath(el) !== shape.container) continue;
      const inside = chapterLinks.filter((link) => el.contains(link.el) && isChapter(link));
      if (inside.length > entries.length) entries = inside;
    }
    if (entries.length) {
      entries = uniqueEntries(entries);
      const nextUrl = pager ? null : findNextPage(doc, pageUrl);
      return { doc, entries, datedOnly: new Set(), shape, pager, nextUrl };
    }
  }

  let found = readChapters(chapterLinks);
  // Chapters named only by their numbers look like page links.
  if (pager && (!found || found.entries.length <= all.length - chapterLinks.length)) {
    const everything = readChapters(all);
    if (everything && (!found || everything.entries.length > found.entries.length)) {
      found = everything;
      pager = null;
    }
  }
  if (!found) return null;
  return { doc, ...found, pager, nextUrl: pager ? null : findNextPage(doc, pageUrl) };
}

const NOT_A_COVER =
  /logo|icon|avatar|banner|advert|\bads?\b|loading|spinner|pixel|captcha|qr|emoji/i;
const COVER_PLACE = /book|cover|thumb|poster|info|story|novel|truyen|anh-bia|bia/i;

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * Pictures of a novel's page that may be its cover, best first. Pages name the
 * cover after the novel, or put it beside the novel's title; the picture meant
 * for sharing is often the site's logo, so it only counts as a guess.
 */
export const findCovers = (doc: Document, pageUrl: string, title: string): string[] => {
  const name = plain(title);
  const slug = plain(listSlug(new URL(pageUrl).pathname).split('/').pop() ?? '');
  const scores = new Map<string, number>();
  const add = (address: string | null | undefined, score: number) => {
    if (!address || address.startsWith('data:')) return;
    try {
      const url = new URL(address, pageUrl);
      if (!/^https?:$/.test(url.protocol)) return;
      scores.set(url.href, Math.max(scores.get(url.href) ?? 0, score));
    } catch {
      /* not an address */
    }
  };

  const shared = metaContent(doc, ['meta[property="og:image"]']);
  if (shared) add(shared, NOT_A_COVER.test(shared) ? 5 : 45);

  const heading = [...doc.querySelectorAll('h1,h2,h3,h4')].find(
    (el) => name && plain(el.textContent ?? '') === name,
  );
  let firstAfterHeading = !!heading;
  for (const img of doc.querySelectorAll('img')) {
    const source =
      ['data-src', 'data-original', 'data-lazy-src', 'data-lazy', 'src']
        .map((attribute) => img.getAttribute(attribute))
        .find((value) => value && !value.startsWith('data:')) ?? null;
    if (!source) continue;
    let score = 0;
    const label = plain(`${img.getAttribute('alt') ?? ''} ${img.getAttribute('title') ?? ''}`);
    if (name && label.includes(name)) score += 50;
    if (slug.length > 3 && plain(source).includes(slug)) score += 30;
    const places: string[] = [];
    for (let el: Element | null = img, i = 0; el && i < 4; el = el.parentElement, i++) {
      places.push(`${el.id} ${el.className}`);
    }
    if (COVER_PLACE.test(places.join(' '))) score += 15;
    const [width, height] = ['width', 'height'].map((a) => parseInt(img.getAttribute(a) ?? '', 10));
    if (width && height) score += height > width ? 15 : -15;
    if (NOT_A_COVER.test(`${source} ${places[0]} ${places[1]} ${label}`)) score -= 60;
    const follows =
      heading && heading.compareDocumentPosition(img) & Node.DOCUMENT_POSITION_FOLLOWING;
    if (follows && firstAfterHeading && score >= 0) {
      score += 40;
      firstAfterHeading = false;
    }
    if (score >= 25) add(source, score);
  }
  return [...scores]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([url]) => url);
};

/** A page with a list of numbered chapters, as opposed to any page with links. */
export const looksLikeNovel = (html: string, pageUrl: string): boolean => {
  const page = parseChapterListPage(html, pageUrl);
  const named = page?.entries.filter(({ text }) => isChapterText(text)).length ?? 0;
  return named >= MIN_CHAPTER_LINKS;
};

/** Puts the pages of one list together, in reading order. */
/** Whether a page links to one of these addresses, other than its own. */
export const linksToAny = (html: string, pageUrl: string, addresses: ReadonlySet<string>) =>
  [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('a[href]')].some(
    (link) => {
      const url = URL.parse(link.getAttribute('href')!, pageUrl)?.href;
      return !!url && url !== pageUrl && addresses.has(url);
    },
  );

export function joinChapterListPages(pages: ChapterListPage[], pageUrl: string): NovelToc {
  const entries = uniqueEntries(pages.flatMap((page) => page.entries));
  const datedOnly = new Set(pages.flatMap((page) => [...page.datedOnly]));
  const metadata = extractMetadata(pages[0]!.doc, pageUrl);
  const coverUrls = findCovers(pages[0]!.doc, pageUrl, metadata.title);
  return {
    ...metadata,
    coverUrl: coverUrls[0] ?? metadata.coverUrl,
    coverUrls,
    chapters: orderChapters(entries, datedOnly).map((entry) => ({
      title: entry.text,
      url: entry.url.href,
    })),
  };
}

/**
 * Parse a web-novel TOC page into title/author/cover metadata plus an ordered
 * chapter list. Returns `null` when the page doesn't look like a chapter list
 * (fewer than `MIN_CHAPTER_LINKS` chapter-like links).
 */
export function parseChapterList(html: string, pageUrl: string): NovelToc | null {
  const page = parseChapterListPage(html, pageUrl);
  return page && joinChapterListPages([page], pageUrl);
}
