import { assertNovelUrlAllowed, renderNovelPage } from './renderNovelPage';
import { bundleAssets, MAX_TOTAL_ASSET_BYTES } from '@/services/send/conversion/assetBundler';
import { Readability } from '@mozilla/readability';
import { sanitizeHtml } from '@/utils/sanitize';
import { detectLanguage } from '@/utils/lang';
import { stubTranslation as _ } from '@/utils/misc';
import { buildEpub } from '@/services/send/conversion/buildEpub';
import { generateCoverSvg } from '@/services/send/conversion/coverGenerator';
import { fetchAuthorImage } from '@/services/send/conversion/faviconFetcher';
import {
  parsePageDocument,
  safeFileName,
  stableIdentifier,
  stripTags,
} from '@/services/send/conversion/convertToEpub';
import {
  isLikelyBotBlock,
  isTransientUpstreamError,
  pageNavigateHeaders,
} from '@/services/send/conversion/httpHeaders';
import { ConversionError } from '@/services/send/conversion/types';
import type { ConvertedBook, EpubChapter, EpubImage } from '@/services/send/conversion/types';
import {
  joinChapterListPages,
  linksToAny,
  parseChapterListPage,
  parseWorkMetadata,
} from './chapterList';
import type { ChapterListPage, NovelChapterLink, NovelToc, WorkMetadata } from './chapterList';
import { dropRepeatedTitle, removeLines } from './novelClean';
import { currentGap, siteAnswered, siteRefused, takeTurn } from './pace';
import {
  type BackgroundRequest,
  clearBackgroundPages,
  fetchInBackground,
  type RunStatus,
} from './backgroundPages';
import { NOVEL_FILE, NOVEL_SOURCE, type NovelRecord } from './novelRecord';

/** Hard cap — a runaway TOC heuristic must not schedule tens of thousands of
 *  requests. Real novels top out around this size. */
export const MAX_NOVEL_CHAPTERS = 5000;
/** Hard cap on the pages one chapter list is read from. */
const MAX_LIST_PAGES = 400;

const PAGE_FETCH_TIMEOUT_MS = 15_000;
const CHAPTER_CONCURRENCY = 4;
/** Pages of a numbered chapter list read at a time. */
const LIST_CONCURRENCY = 4;
/** Below this many characters the "chapter" is a JS-challenge stub or an
 *  extraction miss, not prose. */
const CHAPTER_QUALITY_FLOOR = 100;

export interface FetchedPage {
  html: string;
  finalUrl: string;
}

export type FetchPage = (url: string, signal?: AbortSignal) => Promise<FetchedPage>;
export type FetchCover = (
  url: string,
  referer: string,
) => Promise<{ bytes: ArrayBuffer; mime: string } | null>;

export interface NovelBook extends ConvertedBook {
  chapterCount: number;
  failures: number;
}

/** Why a chapter is missing: the site did not answer, or the page has no text
 *  (locked, or not a chapter). */
export type ChapterFailure = 'unreachable' | 'empty';

export interface NovelChapter extends NovelChapterLink {
  /** Null when the chapter could not be read. */
  html: string | null;
  images: EpubImage[];
  failure?: ChapterFailure;
}

/** Keeps the chapters that are already here, so a stopped download goes on. */
export interface ChapterKeeper {
  load(): Promise<Map<string, NovelChapter>>;
  keep(chapter: NovelChapter): Promise<void>;
}

/** The site stopped answering; asking on would only annoy it. */
export class NovelStoppedError extends Error {
  constructor() {
    super('The site stopped sending chapters');
    this.name = 'NovelStoppedError';
  }
}

export interface NovelDownloadOptions {
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
  /** Stable input for the EPUB identifier. Defaults to the chapter-list URL;
   *  selected volumes supply their chapter URLs so each volume stays distinct. */
  identityKey?: string;
  fetchPage?: FetchPage;
  fetchCover?: FetchCover;
  renderPage?: FetchPage;
  /** Sign-in imports render every chapter, including sites with long public previews. */
  renderChapters?: boolean;
  keeper?: ChapterKeeper;
  /** Give up after this many failed chapters in a row. */
  stopAfter?: number;
  /** Fetch the pages in the app itself, so they come with the screen off.
   *  Not for chapters that must be rendered. */
  background?: Pick<BackgroundRequest, 'id' | 'title' | 'labels'> & {
    onStatus?: (status: RunStatus) => void;
  };
  /** Runtime translator for text baked into the EPUB (failure placeholders).
   *  Strings are declared with `stubTranslation` so the i18n scanner sees
   *  them; pass the app's `_` to localize. */
  translate?: (key: string) => string;
}

const abortError = () => new DOMException('novel import cancelled', 'AbortError');

export function isNovelImportCancelled(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

const isTransientFetchError = (err: unknown): boolean =>
  err instanceof ConversionError && err.code === 'fetch_transient';

/** Extra attempts for an origin that is briefly unreachable, and the base
 *  delay between them (linear backoff: 1s, then 2s). */
const TRANSIENT_RETRIES = 2;
const TRANSIENT_BACKOFF_MS = 1000;

/**
 * Wrap a fetcher with the per-request deadline and a backoff retry, so a
 * briefly-unreachable origin doesn't fail the import outright. A site fronted
 * by Cloudflare can 52x — or simply hang — on most requests for minutes at a
 * time while staying perfectly readable in between, which otherwise leaves the
 * user hammering the button by hand.
 */
const withTransientRetry =
  (fetchPage: FetchPage, paced = false): FetchPage =>
  async (url, signal) => {
    assertNovelUrlAllowed(url);
    for (let attempt = 0; ; attempt++) {
      // Outside the deadline, which is the site's time and not the queue's.
      if (paced) await takeTurn(signal);
      const askedAt = Date.now();
      const deadline = new AbortController();
      const onAbort = () => deadline.abort();
      signal?.addEventListener('abort', onAbort, { once: true });
      let timer: ReturnType<typeof setTimeout> | undefined;
      let failure: unknown;
      try {
        const page = fetchPage(url, deadline.signal);
        // Race rather than trusting the fetcher to observe the abort, so a
        // hung origin can never wedge the import. The deadline expiring is a
        // retryable failure, not the user cancelling.
        page.catch(() => {});
        const answer = await Promise.race([
          page,
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              deadline.abort();
              reject(
                new ConversionError(
                  'The site took too long to respond. Try again in a moment.',
                  'fetch_transient',
                ),
              );
            }, PAGE_FETCH_TIMEOUT_MS);
          }),
        ]);
        if (paced) siteAnswered(Date.now() - askedAt);
        return answer;
      } catch (err) {
        failure = err;
        if (paced && !signal?.aborted && isTransientFetchError(err)) siteRefused();
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      }
      if (attempt >= TRANSIENT_RETRIES || !isTransientFetchError(failure)) throw failure;
      if (signal?.aborted) throw abortError();
      await new Promise((resolve) => setTimeout(resolve, TRANSIENT_BACKOFF_MS * (attempt + 1)));
      if (signal?.aborted) throw abortError();
    }
  };

/**
 * The number of leading bytes scanned for a `<meta>` charset declaration.
 * Matches the prescan window browsers use for the same purpose.
 */
const CHARSET_SNIFF_BYTES = 1024;

/** `charset=` out of a `Content-Type` value, quoted or bare. */
const charsetOf = (contentType: string | null | undefined): string | null =>
  contentType?.match(/charset\s*=\s*['"]?([^'";,\s]+)/i)?.[1] ?? null;

const decoderFor = (label: string | null): TextDecoder | null => {
  if (!label) return null;
  try {
    return new TextDecoder(label, { ignoreBOM: false });
  } catch {
    // An unregistered label ("x-nonsense", a typo) — treat it as undeclared.
    return null;
  }
};

/**
 * `<meta charset=…>` or `<meta http-equiv=content-type content="…charset=…">`
 * from the head of the document. The window is parsed rather than pattern
 * matched, so a declaration sitting in a comment or a script string cannot be
 * mistaken for a real one and the parser handles attribute quoting for us.
 * Decoding it as windows-1252 first is safe: every encoding this matters for
 * is ASCII-compatible in its markup.
 */
const sniffMetaCharset = (bytes: Uint8Array): string | null => {
  const head = new TextDecoder('windows-1252').decode(bytes.subarray(0, CHARSET_SNIFF_BYTES));
  const doc = new DOMParser().parseFromString(head, 'text/html');
  for (const meta of doc.querySelectorAll('meta')) {
    const declared = /^content-type$/i.test(meta.getAttribute('http-equiv') || '')
      ? charsetOf(meta.getAttribute('content'))
      : meta.getAttribute('charset');
    const charset = declared?.trim();
    if (charset) return charset;
  }
  return null;
};

/**
 * Decode a fetched page body the way a browser would.
 *
 * `Response.text()` always decodes as UTF-8 regardless of what the page says,
 * so it turns a legacy-encoded site into mojibake — and Chinese web-novel
 * sites overwhelmingly still serve GB2312/GBK, usually declaring it only in a
 * `<meta>` tag because the HTTP `Content-Type` carries no charset. Follow the
 * sniffing order that gets those pages right: BOM, then the response header,
 * then the `<meta>` prescan.
 */
export function decodeHtmlBody(bytes: Uint8Array, contentType: string | null): string {
  // A BOM outranks every declaration, and `TextDecoder` strips it for us.
  const [b0, b1, b2] = bytes;
  if (b0 === 0xff && b1 === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (b0 === 0xfe && b1 === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  if (b0 === 0xef && b1 === 0xbb && b2 === 0xbf) return new TextDecoder('utf-8').decode(bytes);

  const declared = decoderFor(charsetOf(contentType)) ?? decoderFor(sniffMetaCharset(bytes));
  if (declared) return declared.decode(bytes);

  // Nothing declared. UTF-8 when the bytes actually are UTF-8; otherwise
  // GB18030, which decodes every byte sequence and is what an undeclared
  // legacy page on this part of the web almost always turns out to be.
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('gb18030').decode(bytes);
  }
}

/**
 * Fetch server-rendered chapters with the browser session and browser-shaped
 * headers. JavaScript-only chapters fall back to the native renderer; imports
 * started through sign-in render every chapter so public previews cannot win.
 */
const defaultFetchPage: FetchPage = async (url, signal) => {
  const { browserFetch: tauriFetch } = await import('@/services/webBrowser/browserFetch');
  const res = await tauriFetch(url, {
    headers: pageNavigateHeaders(),
    signal,
    redirect: 'follow',
  });
  if (!res.ok) {
    // 429 and 503 ask for patience: the next try comes later and slower.
    if (isTransientUpstreamError(res.status) || res.status === 429 || res.status === 503) {
      throw new ConversionError(
        `The site is temporarily unavailable (HTTP ${res.status}). Try again in a moment.`,
        'fetch_transient',
      );
    }
    // One missing page says nothing about the pace; a closed door does.
    if (isLikelyBotBlock(res.status)) siteRefused();
    throw new ConversionError(
      isLikelyBotBlock(res.status)
        ? `The site blocked the request (HTTP ${res.status}). Try again later.`
        : `Could not fetch the page (HTTP ${res.status}).`,
      'fetch_failed',
    );
  }
  const body = new Uint8Array(await res.arrayBuffer());
  return {
    html: decodeHtmlBody(body, res.headers.get('content-type')),
    finalUrl: res.url || url,
  };
};

const defaultFetchCover: FetchCover = (url, referer) =>
  fetchAuthorImage(url, referer).catch(() => null);

export interface FetchNovelTocOptions {
  /** The chapter list captured after the user signs in and navigates. */
  page?: FetchedPage;
  fetchPage?: FetchPage;
  /** Reads list pages with the browser when plain requests are turned down. */
  renderPage?: FetchPage;
  /** Pages of the chapter list read so far. */
  onPage?: (done: number, total: number) => void;
  signal?: AbortSignal;
}

/** Fetch a chapter list, all its pages, into a capped, ordered list. */
export async function fetchNovelToc(
  url: string,
  options: FetchNovelTocOptions = {},
): Promise<NovelToc> {
  const fetchPage = withTransientRetry(options.fetchPage ?? defaultFetchPage, !options.fetchPage);
  const { signal, onPage } = options;
  const renderPage =
    options.renderPage ??
    (options.page && !options.fetchPage
      ? (address: string, stop?: AbortSignal) => renderNovelPage(address, stop)
      : undefined);
  const unreadable = () =>
    new ConversionError(
      _('A page of the chapter list could not be read. Try again in a moment.'),
      'fetch_failed',
    );
  const fetchListPage = async (address: string): Promise<FetchedPage> => {
    try {
      return await fetchPage(address, signal);
    } catch (error) {
      if (isNovelImportCancelled(error) || signal?.aborted) throw abortError();
      if (renderPage) return await renderPage(address, signal);
      throw unreadable();
    }
  };

  const start = options.page ?? (await fetchPage(url, signal));
  assertNovelUrlAllowed(start.finalUrl);
  let listUrl = start.finalUrl;
  let found = parseChapterListPage(start.html, listUrl);
  if (found?.pager && found.pager.current > 1) {
    // The link was to a later page: the list starts at page 1.
    const page = await fetchListPage(found.pager.firstUrl);
    assertNovelUrlAllowed(page.finalUrl);
    listUrl = page.finalUrl;
    found = parseChapterListPage(page.html, listUrl);
  }
  if (!found) {
    throw new ConversionError(
      'No chapter list found on this page. Open the novel’s table-of-contents page and try again.',
      'parse_failed',
    );
  }

  const first = found;
  const pages: ChapterListPage[] = [first];
  const known = new Set(first.entries.map((entry) => entry.url.href));
  const visited = new Set([listUrl]);
  let last = first.pager?.last ?? 1;
  onPage?.(1, last);
  // Returns whether the page had chapters that the ones before it did not.
  const addPage = (fetched: FetchedPage): ChapterListPage | null => {
    assertNovelUrlAllowed(fetched.finalUrl);
    const page = parseChapterListPage(fetched.html, fetched.finalUrl, first.shape);
    const before = known.size;
    for (const entry of page?.entries ?? []) known.add(entry.url.href);
    if (!page || known.size === before) return null;
    pages.push(page);
    if (first.pager && page.pager?.prefix === first.pager.prefix) {
      last = Math.max(last, page.pager.last);
    }
    onPage?.(pages.length, Math.max(last, pages.length));
    return page;
  };
  // A site that turns a page down may still answer 200. Such an answer links to
  // nothing of the list; taken for the end, it would cut the list short.
  const isTurnedDown = ({ html, finalUrl }: FetchedPage) =>
    !parseChapterListPage(html, finalUrl, first.shape) &&
    !linksToAny(html, finalUrl, new Set([...visited, ...known]));
  const readListPage = async (address: string): Promise<FetchedPage> => {
    let page = await fetchListPage(address);
    if (isTurnedDown(page)) page = await (renderPage ?? fetchListPage)(address, signal);
    if (isTurnedDown(page)) throw unreadable();
    return page;
  };
  const isFull = () => pages.length >= MAX_LIST_PAGES || known.size >= MAX_NOVEL_CHAPTERS;

  if (first.pager) {
    const { prefix, suffix } = first.pager;
    let next = 2;
    let more = true;
    while (more && next <= last && !isFull()) {
      const numbers = Array.from(
        { length: Math.min(LIST_CONCURRENCY, last - next + 1) },
        (_x, i) => next + i,
      );
      next += numbers.length;
      const fetched = await Promise.all(
        numbers.map((number) => readListPage(`${prefix}${number}${suffix}`)),
      );
      // A site may answer every page number with the same list.
      for (const page of fetched) more = more && addPage(page) !== null;
    }
  } else {
    let nextUrl = first.nextUrl;
    while (nextUrl && !visited.has(nextUrl) && !isFull()) {
      visited.add(nextUrl);
      nextUrl = addPage(await readListPage(nextUrl))?.nextUrl ?? null;
    }
  }

  const toc = joinChapterListPages(pages, listUrl);
  const chapters = toc.chapters.slice(0, MAX_NOVEL_CHAPTERS);
  return {
    ...toc,
    ...(await backfillMetadata(toc, chapters, fetchPage, signal)),
    chapters,
    listUrl: listUrl.replace(/#.*$/, ''),
  };
}

/**
 * A chapter-index page is often just a list of links, with the work's real
 * title and author only on the chapter pages. When the index could offer no
 * more than a page-level guess, ask the first chapter instead. Best-effort:
 * the guess stands if that fetch or parse comes up empty.
 */
async function backfillMetadata(
  toc: NovelToc,
  chapters: NovelChapterLink[],
  fetchPage: FetchPage,
  signal?: AbortSignal,
): Promise<Partial<NovelToc>> {
  const first = chapters[0];
  if (!first || (!toc.weak.title && !toc.weak.author)) return {};
  let found: WorkMetadata;
  try {
    const { html } = await fetchPage(first.url, signal);
    found = parseWorkMetadata(html);
  } catch (err) {
    if (isNovelImportCancelled(err) || signal?.aborted) throw abortError();
    return {};
  }
  return {
    ...(toc.weak.title && found.title ? { title: found.title } : {}),
    ...(toc.weak.author && found.author ? { author: found.author } : {}),
  };
}

const escapeHtml = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Selectors novel sites use for the chapter body when Readability mis-scores
// the page (bare `<div id="content">` full of `<br>`-separated text lines is
// common and scores poorly).
const CHAPTER_CONTENT_SELECTORS = [
  '#chaptercontent',
  '#chapter-content',
  '.chapter-content',
  '#booktxt',
  '#content',
  '.read-content',
  'article',
  '.content',
];

const normalizeTitle = (s: string): string => s.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Extract one chapter's prose. Readability first, known content selectors as
 * fallback; assets are bundled separately and the TOC's chapter title is prepended as the
 * canonical heading.
 */
export function extractChapterHtml(
  pageHtml: string,
  chapterTitle: string,
  pageUrl: string,
): string | null {
  let content: string | null = null;
  try {
    // Readability mutates the document it scores, so give it its own parse.
    const doc = parsePageDocument(pageHtml, pageUrl);
    content = new Readability(doc).parse()?.content ?? null;
  } catch {
    content = null;
  }
  if (!content || stripTags(content).length < CHAPTER_QUALITY_FLOOR) {
    const doc = parsePageDocument(pageHtml, pageUrl);
    for (const selector of CHAPTER_CONTENT_SELECTORS) {
      const el = doc.querySelector(selector);
      if (el && stripTags(el.innerHTML).length >= CHAPTER_QUALITY_FLOOR) {
        content = el.innerHTML;
        break;
      }
    }
  }
  if (!content || stripTags(content).length < CHAPTER_QUALITY_FLOOR) return null;

  const body = new DOMParser().parseFromString(content, 'text/html').body;
  body.querySelectorAll('video, audio').forEach((el) => el.remove());
  // Drop a leading heading that duplicates the TOC title — the canonical
  // heading is prepended below.
  const heading = body.querySelector('h1, h2, h3');
  if (heading && normalizeTitle(heading.textContent || '') === normalizeTitle(chapterTitle)) {
    heading.remove();
  }
  dropRepeatedTitle(body, chapterTitle);
  return `<h1>${escapeHtml(chapterTitle)}</h1>\n${sanitizeHtml(body.innerHTML)}`;
}

/**
 * Download the chapters of a list. Chapters that cannot be read come back
 * without text rather than ending a long download.
 */
export async function downloadChapters(
  links: NovelChapterLink[],
  options: NovelDownloadOptions = {},
): Promise<NovelChapter[]> {
  const fetchPage = withTransientRetry(options.fetchPage ?? defaultFetchPage, !options.fetchPage);
  const translate = options.translate ?? ((key: string) => key);
  const { onProgress, keeper, stopAfter = Infinity } = options;
  const controller = new AbortController();
  const signal = controller.signal;
  const onAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onAbort, { once: true });
  if (options.signal?.aborted) controller.abort();
  try {
    signal.throwIfAborted();

    const total = links.length;
    const kept = await keeper?.load();
    const results: NovelChapter[] = new Array(total);
    const missing: number[] = [];
    let remainingAssetBytes = MAX_TOTAL_ASSET_BYTES;
    for (const [index, link] of links.entries()) {
      const chapter = kept?.get(link.url);
      if (chapter?.html) {
        results[index] = { ...chapter, ...link };
        for (const image of chapter.images) remainingAssetBytes -= image.bytes.byteLength;
      } else {
        missing.push(index);
      }
    }
    let assetQueue: Promise<unknown> = Promise.resolve();
    const renderPage =
      options.renderPage ??
      (!options.fetchPage
        ? (url: string, signal?: AbortSignal) => renderNovelPage(url, signal, translate)
        : undefined);
    let failedInARow = 0;
    let stopped = false;
    let done = total - missing.length;
    let cursor = 0;
    if (done) onProgress?.(done, total);

    const fetchChapter = async (url: string): Promise<FetchedPage> => {
      try {
        return await fetchPage(url, signal);
      } catch (err) {
        // One retry on transient network errors; user cancellation propagates.
        if (isNovelImportCancelled(err) || signal.aborted) {
          controller.abort();
          throw abortError();
        }
        // A 52x has already been retried with backoff — don't double up.
        if (isTransientFetchError(err)) throw err;
        return await fetchPage(url, signal);
      }
    };

    /** The chapter's text out of its page, rendering the page when the
     *  fetched one has none. */
    const readInto = async (
      chapter: NovelChapter,
      link: NovelChapterLink,
      first: () => Promise<{ page: FetchedPage; rendered: boolean }>,
    ) => {
      let { page, rendered } = await first();
      let html = extractChapterHtml(page.html, link.title, page.finalUrl);
      if (html === null && renderPage && !rendered) {
        assertNovelUrlAllowed(page.finalUrl);
        page = await renderPage(page.finalUrl, signal);
        html = extractChapterHtml(page.html, link.title, page.finalUrl);
      }
      if (html === null) {
        chapter.failure = 'empty';
        return;
      }
      const content = html;
      const finalUrl = page.finalUrl;
      const bundled = assetQueue.then(async () => {
        if (signal.aborted) throw abortError();
        const bundle = await bundleAssets(content, finalUrl, {
          maxBytes: remainingAssetBytes,
          signal,
        });
        remainingAssetBytes -= bundle.images.reduce(
          (sum, image) => sum + image.bytes.byteLength,
          0,
        );
        return bundle;
      });
      assetQueue = bundled.catch(() => {});
      const bundle = await bundled;
      chapter.html = bundle.html;
      chapter.images = bundle.images;
    };

    const counted = async () => {
      done++;
      onProgress?.(done, total);
      // Extraction is main-thread CPU work (Tauri IPC can't run in a Worker) —
      // yield between chapters so a long download doesn't freeze the UI.
      await new Promise((resolve) => setTimeout(resolve, 0));
    };

    if (options.background && !options.renderChapters && !options.fetchPage && missing.length) {
      const waiting = new Map(missing.map((index) => [links[index]!.url, index]));
      const pages = fetchInBackground(
        {
          ...options.background,
          urls: [...waiting.keys()],
          headers: pageNavigateHeaders(),
          gapMs: currentGap(),
          had: done,
          total,
        },
        signal,
        options.background.onStatus,
      );
      let ended: RunStatus;
      while (true) {
        const next = await pages.next();
        if (next.done) {
          ended = next.value;
          break;
        }
        const { url, page } = next.value;
        const index = waiting.get(url);
        if (index === undefined) continue;
        waiting.delete(url);
        const link = links[index]!;
        const chapter: NovelChapter = { ...link, html: null, images: [] };
        try {
          if (!page) throw new ConversionError('The site did not answer.', 'fetch_failed');
          assertNovelUrlAllowed(page.finalUrl);
          await readInto(chapter, link, async () => {
            if (page.status >= 200 && page.status < 300) {
              return {
                page: {
                  html: decodeHtmlBody(page.bytes, page.contentType),
                  finalUrl: page.finalUrl,
                },
                rendered: false,
              };
            }
            if (!renderPage || isLikelyBotBlock(page.status)) {
              throw new ConversionError(
                `Could not fetch the page (HTTP ${page.status}).`,
                'fetch_failed',
              );
            }
            return { page: await renderPage(link.url, signal), rendered: true };
          });
        } catch (err) {
          if (isNovelImportCancelled(err) || signal.aborted) throw abortError();
          chapter.failure = 'unreachable';
        }
        results[index] = chapter;
        if (chapter.html !== null) await keeper?.keep(chapter);
        await counted();
      }
      if (ended.state === 'paused') throw abortError();
      if (ended.state === 'refused') throw new NovelStoppedError();
      if (ended.state === 'offline') {
        throw new ConversionError(
          'The phone was offline for a long time. Continue when it is back online.',
          'fetch_transient',
        );
      }
      for (const index of waiting.values()) {
        results[index] = { ...links[index]!, html: null, images: [], failure: 'unreachable' };
      }
      void clearBackgroundPages(options.background.id);
      return results;
    }

    const worker = async () => {
      while (true) {
        if (signal.aborted) throw abortError();
        if (stopped) return;
        const index = missing[cursor++];
        if (index === undefined) return;
        const link = links[index]!;
        const chapter: NovelChapter = { ...link, html: null, images: [] };
        try {
          assertNovelUrlAllowed(link.url);
          await readInto(chapter, link, async () => {
            try {
              if (options.renderChapters && renderPage) {
                return { page: await renderPage(link.url, signal), rendered: true };
              }
              return { page: await fetchChapter(link.url), rendered: false };
            } catch (err) {
              if (
                signal.aborted ||
                isNovelImportCancelled(err) ||
                !renderPage ||
                options.renderChapters ||
                isTransientFetchError(err)
              )
                throw err;
              return { page: await renderPage(link.url, signal), rendered: true };
            }
          });
        } catch (err) {
          if (isNovelImportCancelled(err) || signal.aborted) {
            controller.abort();
            throw abortError();
          }
          chapter.failure = 'unreachable';
        }
        results[index] = chapter;
        if (chapter.html !== null) {
          failedInARow = 0;
          await keeper?.keep(chapter);
        } else if (chapter.failure === 'unreachable' && ++failedInARow >= stopAfter) {
          stopped = true;
          return;
        }
        await counted();
        // Extraction is main-thread CPU work (Tauri IPC can't run in a Worker) —
        // yield between chapters so a long download doesn't freeze the UI.
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    };
    await Promise.all(Array.from({ length: Math.min(CHAPTER_CONCURRENCY, total) }, worker));
    if (stopped) throw new NovelStoppedError();
    return results;
  } finally {
    options.signal?.removeEventListener('abort', onAbort);
  }
}

export interface BuildNovelOptions
  extends Pick<
    NovelDownloadOptions,
    'identityKey' | 'fetchCover' | 'renderChapters' | 'translate' | 'signal'
  > {
  /** Lines to leave out of every chapter, see `findRepeatedLines`. */
  removedLines?: string[];
  /** The cover the reader saw and kept; null for a drawn one. */
  cover?: NovelCover | null;
}

export interface NovelCover {
  bytes: ArrayBuffer;
  mime: string;
}

/** The covers a novel's page offers, best first, until one can be had. */
export const fetchNovelCover = async (
  urls: string[],
  referer: string,
  fetchCover: FetchCover = defaultFetchCover,
): Promise<(NovelCover & { url: string }) | null> => {
  for (const url of urls) {
    try {
      assertNovelUrlAllowed(url);
    } catch {
      continue;
    }
    const cover = await fetchCover(url, referer);
    if (cover) return { ...cover, url };
  }
  return null;
};

export const coverImage = ({ bytes, mime }: NovelCover): EpubImage => ({
  path: `cover.${mime.split('/')[1]?.replace('jpeg', 'jpg').replace(/\+.*$/, '') || 'jpg'}`,
  bytes,
  mime,
});

/** A chapter's text as it goes into the book. */
export const chapterForBook = (
  chapter: NovelChapter,
  removedLines: string[],
  translate: (key: string) => string,
): EpubChapter => ({
  title: chapter.title,
  html:
    chapter.html === null
      ? `<h1>${escapeHtml(chapter.title)}</h1>` +
        `<p>${escapeHtml(translate(_('This chapter could not be downloaded.')))}</p>` +
        `<p><a href="${escapeHtml(chapter.url)}">${escapeHtml(chapter.url)}</a></p>`
      : removeLines(chapter.html, removedLines),
});

export const uniqueImages = (images: EpubImage[]): EpubImage[] => [
  ...new Map(images.map((image) => [image.path, image])).values(),
];

/** Assemble downloaded chapters into one EPUB that remembers where it is from. */
export async function buildNovel(
  toc: NovelToc,
  chapters: NovelChapter[],
  sourceUrl: string,
  options: BuildNovelOptions = {},
): Promise<NovelBook> {
  const fetchCover = options.fetchCover ?? defaultFetchCover;
  const translate = options.translate ?? ((key: string) => key);
  const { identityKey = sourceUrl, removedLines = [], renderChapters = false, signal } = options;
  signal?.throwIfAborted();

  const chosen =
    options.cover === undefined && toc.coverUrl
      ? await fetchCover(toc.coverUrl, sourceUrl)
      : options.cover;
  let cover = chosen ? coverImage(chosen) : undefined;
  if (!cover) {
    const siteName = (() => {
      try {
        return new URL(sourceUrl).hostname.replace(/^www\./, '');
      } catch {
        return '';
      }
    })();
    cover = generateCoverSvg({ title: toc.title, author: toc.author, siteName });
  }

  // Sample prose (not placeholder text) for language detection.
  let sample = '';
  for (const { html } of chapters) {
    if (html) sample += ` ${stripTags(html)}`;
    if (sample.length >= 2048) break;
  }
  const language = detectLanguage(`${toc.title} ${sample}`.slice(0, 2048)) || 'en';

  const record: NovelRecord = {
    version: 1,
    sourceUrl,
    renderChapters,
    removedLines,
    chapters: chapters.map(({ title, url, html }) => ({
      title,
      url,
      ...(html === null && { missing: true }),
    })),
  };
  signal?.throwIfAborted();
  const blob = await buildEpub(
    chapters.map((chapter) => chapterForBook(chapter, removedLines, translate)),
    {
      title: toc.title,
      author: toc.author,
      language,
      identifier: stableIdentifier(identityKey),
      source: `${NOVEL_SOURCE}${sourceUrl}`,
    },
    uniqueImages(chapters.flatMap(({ images }) => images)),
    cover,
    [{ path: NOVEL_FILE, text: JSON.stringify(record) }],
  );
  const file = new File([blob], `${safeFileName(toc.title)}.epub`, {
    type: 'application/epub+zip',
  });
  signal?.throwIfAborted();
  return {
    file,
    title: toc.title,
    author: toc.author,
    chapterCount: chapters.length,
    failures: chapters.filter(({ html }) => html === null).length,
  };
}

/** Download every chapter of a parsed novel TOC and assemble a single EPUB. */
export async function downloadNovel(
  toc: NovelToc,
  sourceUrl: string,
  options: NovelDownloadOptions = {},
): Promise<NovelBook> {
  const links = toc.chapters.slice(0, MAX_NOVEL_CHAPTERS);
  return buildNovel(toc, await downloadChapters(links, options), sourceUrl, options);
}
