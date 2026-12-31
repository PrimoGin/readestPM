'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MdMenuBook } from 'react-icons/md';
import Dialog from '@/components/Dialog';
import SegmentedTabs from '@/components/lucian/SegmentedTabs';
import { useTranslation } from '@/hooks/useTranslation';
import type { NovelToc } from '@/services/novel/chapterList';
import { findRepeatedLines, type RepeatedLine } from '@/services/novel/novelClean';
import { useNovelDownloads } from '@/services/novel/novelDownloads';
import {
  buildNovel,
  fetchNovelToc,
  isNovelImportCancelled,
  type NovelChapter,
  type NovelCover,
} from '@/services/novel/novelImport';
import { type NovelRecord, novelSourceOf } from '@/services/novel/novelRecord';
import type { NovelJob } from '@/services/novel/novelStore';
import { canFetchInBackground } from '@/services/novel/backgroundPages';
import { extendNovel, findNews, readNovelRecord } from '@/services/novel/novelUpdate';
import { loadNovelSpeed, type NovelSpeed, saveNovelSpeed } from '@/services/novel/pace';
import type { WebBrowserPage } from '@/services/webBrowser/webBrowser';
import { openWebBrowser } from '@/services/webBrowser/webBrowser';
import { getWebBrowserOptions } from '@/services/webBrowser/webBrowserOptions';
import type { Book } from '@/types/book';
import { formatTitle } from '@/utils/book';
import { eventDispatcher } from '@/utils/event';
import NovelCoverPicker from './NovelCoverPicker';
import { ChapterChecklist, ChapterRange, NovelReview } from './NovelSteps';

/** What the dialog opens with. */
export type NovelStart =
  | { update: Book }
  | { url: string; page?: WebBrowserPage }
  | { download: string };

interface ImportNovelDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Hand the finished `.epub` to the normal library import path. `book` is
   *  the one on the shelf it takes the place of. */
  onImport: (file: File, book?: Book) => Promise<void>;
  /** Books on the shelf that were made here. */
  novels?: Book[];
  openBook?: (book: Book) => Promise<File>;
  start?: NovelStart | null;
}

type Phase = 'url' | 'preview' | 'download' | 'review' | 'saving';

/** A book that gets its new chapters. */
interface Update {
  book: Book;
  file: File;
  record: NovelRecord & { drawnCover: boolean };
  /** How many of the listed chapters fill gaps; they come first. */
  gaps: number;
}

const jobIdOf = (book: Book) => `update:${book.metaHash ?? book.hash}`;

/**
 * Modal for the Library import-menu's "From Web Novel" entry: paste the TOC
 * URL, confirm the detected chapter list (heuristics can misfire — never start
 * a hundreds-of-requests download unconfirmed), let it download (which goes on
 * when the dialog closes), then look over missing chapters and ad lines. A book
 * made here can get its new chapters the same way. Tauri-only, like "From Web Browser" — a web build
 * can't fetch cross-origin pages.
 */
const ImportNovelDialog: React.FC<ImportNovelDialogProps> = ({
  isOpen,
  onClose,
  onImport,
  novels = [],
  openBook,
  start,
}) => {
  const _ = useTranslation();
  const [url, setUrl] = useState('');
  const [phase, setPhase] = useState<Phase>('url');
  const [toc, setToc] = useState<NovelToc | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [renderChapters, setRenderChapters] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listPages, setListPages] = useState({ done: 0, total: 0 });
  const [selectedChapterIndexes, setSelectedChapterIndexes] = useState<Set<number>>(
    () => new Set(),
  );
  const [bookTitle, setBookTitle] = useState('');
  const [titleEdited, setTitleEdited] = useState(false);
  const [update, setUpdate] = useState<Update | null>(null);
  const { downloads, load, add, pause, resume, remove, chaptersOf, watch } = useNovelDownloads();
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [speed, setSpeed] = useState<NovelSpeed>(loadNovelSpeed);
  const [cover, setCover] = useState<NovelCover | null>(null);
  const [downloaded, setDownloaded] = useState<NovelChapter[]>([]);
  const [adLines, setAdLines] = useState<RepeatedLine[]>([]);
  const [removedLines, setRemovedLines] = useState<Set<string>>(() => new Set());
  const abortRef = useRef<AbortController | null>(null);
  const requestRef = useRef(0);

  const chapters = toc?.chapters ?? [];

  const current = downloads.find(({ job }) => job.id === currentId);
  const job = current?.job ?? null;
  const progress = { done: current?.done ?? 0, total: current?.job.links.length ?? 0 };

  // Reset transient state every time the dialog reopens.
  useEffect(() => {
    if (!isOpen) return;
    setUrl('');
    setPhase('url');
    setToc(null);
    setSourceUrl('');
    setRenderChapters(false);
    setBusy(false);
    setError(null);
    setSelectedChapterIndexes(new Set());
    setBookTitle('');
    setTitleEdited(false);
    setUpdate(null);
    setCurrentId(null);
    setCover(null);
    setDownloaded([]);
    void load();
    if (start && 'update' in start) void startUpdate(start.update);
    if (start && 'url' in start) {
      setUrl(start.url);
      void fetchToc({ target: start.url, fallback: start.page, updating: null });
    }
    if (start && 'download' in start) openDownload(start.download);
    return () => {
      requestRef.current++;
      abortRef.current?.abort();
      watch(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, start]);

  // The last chapter came while the dialog was open.
  const isReady = phase === 'download' && current?.state === 'ready';
  useEffect(() => {
    if (isOpen && isReady && current) void review(current.job);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isReady]);

  const close = () => {
    requestRef.current++;
    abortRef.current?.abort();
    onClose();
  };

  const surfaceError = (e: unknown) => {
    // Tauri's `invoke` rejects with the raw Err string from Rust; our
    // pipeline throws Error objects — surface either shape directly.
    const message =
      e instanceof Error
        ? _(e.message)
        : typeof e === 'string'
          ? e
          : _('Could not fetch this page');
    setError(message);
  };

  const startsAtTheBeginning = (indexes: number[]) =>
    indexes.every((index, position) => index === position);

  const suggestedBookTitle = (novel: NovelToc, selected: Set<number>): string => {
    if (selected.size === 0) return novel.title;

    const indexes = [...selected].sort((a, b) => a - b);
    // From the beginning it is the novel itself, and can grow later.
    if (startsAtTheBeginning(indexes)) return novel.title;
    const first = indexes[0]! + 1;
    const last = indexes[indexes.length - 1]! + 1;
    if (indexes.length === 1) {
      return _('{{title}} Chapter {{chapter}}', { title: novel.title, chapter: first });
    }
    if (
      indexes.every((index, position) => position === 0 || index === indexes[position - 1]! + 1)
    ) {
      return _('{{title}} Chapters {{first}} - {{last}}', {
        title: novel.title,
        first,
        last,
      });
    }
    return _('{{title}} ({{count}} chapters)', {
      title: novel.title,
      count: indexes.length,
    });
  };

  const updateChapterSelection = (selected: Set<number>) => {
    setSelectedChapterIndexes(selected);
    if (toc && !titleEdited) setBookTitle(suggestedBookTitle(toc, selected));
  };

  const fetchToc = async ({
    page,
    fallback,
    updating = update,
    target = page?.url ?? (updating ? updating.record.sourceUrl : url.trim()),
  }: {
    /** The list as the signed-in browser shows it; its chapters need that browser too. */
    page?: WebBrowserPage;
    /** The same for a list that may be read without the browser. */
    fallback?: WebBrowserPage;
    updating?: Update | null;
    target?: string;
  } = {}) => {
    if (!/^https?:\/\//i.test(target)) {
      setError(_('Enter a URL starting with http:// or https://'));
      return;
    }
    const request = ++requestRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError(null);
    setListPages({ done: 0, total: 0 });
    try {
      let seen = page;
      const read = () =>
        fetchNovelToc(target, {
          signal: controller.signal,
          onPage: (done, total) => request === requestRef.current && setListPages({ done, total }),
          ...(seen ? { page: { html: seen.html, finalUrl: seen.url } } : {}),
        });
      let parsed: NovelToc;
      try {
        parsed = await read();
      } catch (e) {
        if (!fallback || isNovelImportCancelled(e) || controller.signal.aborted) throw e;
        seen = fallback;
        parsed = await read();
      }
      if (request !== requestRef.current || controller.signal.aborted) return;
      let listed = parsed;
      if (updating) {
        const news = findNews(updating.record, parsed.chapters);
        if (!news) {
          setError(_('This chapter list has none of the chapters in the book.'));
          return;
        }
        const canHaveCover = updating.record.drawnCover && !!parsed.coverUrls?.length;
        if (!news.added.length && !news.missing.length && !canHaveCover) {
          eventDispatcher.dispatch('toast', { type: 'info', message: _('No new chapters yet') });
          close();
          return;
        }
        listed = { ...parsed, chapters: [...news.missing, ...news.added] };
        setUpdate({ ...updating, gaps: news.missing.length });
      }
      const selected = new Set(listed.chapters.map((_, index) => index));
      setToc(listed);
      setSourceUrl(parsed.listUrl ?? target);
      setRenderChapters(!!seen || !!updating?.record.renderChapters);
      setSelectedChapterIndexes(selected);
      setBookTitle(
        updating ? formatTitle(updating.book.title) : suggestedBookTitle(parsed, selected),
      );
      setTitleEdited(false);
      setPhase('preview');
    } catch (e) {
      if (request === requestRef.current && !isNovelImportCancelled(e)) surfaceError(e);
    } finally {
      if (request === requestRef.current) {
        setBusy(false);
        abortRef.current = null;
      }
    }
  };

  const openUpdate = async (book: Book): Promise<Update> => {
    const file = await openBook?.(book);
    const record = file && (await readNovelRecord(file));
    if (!file || !record) throw new Error(_('This book does not know where it came from.'));
    return { book, file, record, gaps: 0 };
  };

  const startUpdate = async (book: Book) => {
    const request = ++requestRef.current;
    setBusy(true);
    setError(null);
    try {
      const opened = await openUpdate(book);
      if (request !== requestRef.current) return;
      setUpdate(opened);
      setUrl(opened.record.sourceUrl);
      await fetchToc({ updating: opened });
    } catch (e) {
      if (request === requestRef.current) {
        surfaceError(e);
        setBusy(false);
      }
    }
  };

  const signIn = async () => {
    const target = update?.record.sourceUrl ?? url.trim();
    if (busy || !/^https?:\/\//i.test(target)) {
      if (!busy) setError(_('Enter a URL starting with http:// or https://'));
      return;
    }
    setBusy(true);
    setError(null);
    const request = ++requestRef.current;
    try {
      const options = getWebBrowserOptions(_, document.documentElement.dataset['eink'] === 'true');
      options.labels.clipPage = _('Use Chapter List');
      const result = await openWebBrowser(target, options);
      if (request !== requestRef.current) return;
      if (result.page) {
        setUrl(result.page.url);
        await fetchToc({ page: result.page });
      }
    } catch (e) {
      if (request === requestRef.current) surfaceError(e);
    } finally {
      if (request === requestRef.current) setBusy(false);
    }
  };

  const openDownload = (id: string) => {
    requestRef.current++;
    abortRef.current?.abort();
    setBusy(false);
    setError(null);
    setCurrentId(id);
    watch(id);
    setPhase('download');
  };

  const startDownload = async () => {
    if (!toc) return;
    const links = toc.chapters.filter((_, index) => selectedChapterIndexes.has(index));
    const title = bookTitle.trim();
    if (!title) return;
    const indexes = [...selectedChapterIndexes].sort((a, b) => a - b);
    const next: NovelJob = {
      id: update
        ? jobIdOf(update.book)
        : startsAtTheBeginning(indexes)
          ? sourceUrl
          : [sourceUrl, ...links.map((chapter) => chapter.url)].join('\n'),
      toc: { ...toc, title, chapters: links },
      sourceUrl,
      renderChapters,
      links,
      savedAt: Date.now(),
      cover,
      ...(update && { bookMetaHash: update.book.metaHash ?? update.book.hash }),
    };
    if (links.length === 0) {
      // Only the cover is new.
      if (update && cover) await save(next, [], new Set());
      return;
    }
    openDownload(next.id);
    await add(next);
  };

  const bookOf = (saved: NovelJob): Book | undefined => {
    if (!saved.bookMetaHash) return undefined;
    const book = novels.find((b) => (b.metaHash ?? b.hash) === saved.bookMetaHash);
    if (!book) throw new Error(_('This book is no longer on the shelf.'));
    return book;
  };

  /** Straight into the library when there is nothing to decide. */
  const review = async (saved: NovelJob) => {
    const request = requestRef.current;
    try {
      const book = bookOf(saved);
      const known = new Set(book && (await openUpdate(book)).record.removedLines);
      const result = await chaptersOf(saved.id);
      if (request !== requestRef.current) return;
      const texts = result.flatMap(({ html }) => html ?? []);
      if (!texts.length) {
        setDownloaded(result);
        setError(_('No chapters could be downloaded.'));
        return;
      }
      const lines = findRepeatedLines(texts).filter(({ key }) => !known.has(key));
      const unwanted = new Set(lines.map(({ key }) => key));
      setDownloaded(result);
      setAdLines(lines);
      setRemovedLines(unwanted);
      if (lines.length || texts.length < result.length) setPhase('review');
      else await save(saved, result, unwanted);
    } catch (e) {
      surfaceError(e);
    }
  };

  /** After the last step failed: again from there, or from the site when no
   *  chapter came. */
  const tryAgain = (saved: NovelJob) => {
    setError(null);
    if (downloaded.length && downloaded.every(({ html }) => !html)) resume(saved.id);
    else void review(saved);
  };

  const save = async (saved: NovelJob, result: NovelChapter[], removed: Set<string>) => {
    setPhase('saving');
    setError(null);
    // Lets the screen change before the work that holds it.
    await new Promise((resolve) => setTimeout(resolve, 30));
    try {
      const options = { removedLines: [...removed], translate: _, cover: saved.cover };
      const replaced = bookOf(saved);
      const made = replaced
        ? await extendNovel((await openUpdate(replaced)).file, result, options)
        : await buildNovel(saved.toc, result, saved.sourceUrl, {
            ...options,
            identityKey: saved.id,
            renderChapters: saved.renderChapters,
          });
      await onImport(made.file, replaced);
      await remove(saved.id);
      eventDispatcher.dispatch('toast', {
        type: 'success',
        message: !replaced
          ? _('Imported “{{title}}”', { title: made.title })
          : result.length
            ? _('{{count}} chapters added', { count: result.filter(({ html }) => html).length })
            : _('Cover added'),
        timeout: 3000,
      });
      onClose();
    } catch (e) {
      setPhase(result.length ? 'review' : 'preview');
      surfaceError(e);
    }
  };

  const changeSpeed = (next: NovelSpeed) => {
    setSpeed(next);
    saveNovelSpeed(next);
  };

  const allChaptersSelected =
    chapters.length > 0 && selectedChapterIndexes.size === chapters.length;
  const onShelf = update
    ? undefined
    : novels.find((book) => toc && sourceUrl && novelSourceOf(book) === sourceUrl);
  const isUpdate = !!update || !!job?.bookMetaHash;
  const downloadError = error ?? (current?.error ? _(current.error) : null);
  // All chapters are here, but the book could not be made of them.
  const stuck = current?.state === 'ready' && !!error;
  const speedPicker = (
    <div className='flex flex-col gap-1.5'>
      <span className='text-base-content/70 text-xs'>{_('Download Speed')}</span>
      <SegmentedTabs<NovelSpeed>
        label={_('Download Speed')}
        options={[
          { value: 'gentle', label: _('Gentle') },
          { value: 'fast', label: _('Fast') },
          { value: 'fastest', label: _('Fastest') },
        ]}
        value={speed}
        onChange={changeSpeed}
      />
      {speed === 'fastest' && (
        <p className='text-base-content/60 text-xs leading-relaxed'>
          {_('Some sites turn away readers who ask this fast.')}
        </p>
      )}
    </div>
  );
  const percent = Math.round((progress.done / (progress.total || 1)) * 100);

  return (
    <Dialog
      isOpen={isOpen}
      onClose={close}
      title={isUpdate ? _('Update Chapters') : _('Import Web Novel')}
      // Size to content — same override as WebSourcesDialog.
      boxClassName='sm:w-[480px]! sm:max-w-[480px]! sm:h-auto! sm:max-h-[80vh]!'
    >
      <div className='flex flex-col gap-4 pb-6 pt-2'>
        {phase === 'url' && (
          <>
            <p className='text-base-content/60 text-sm leading-relaxed'>
              {_(
                'Paste the link to a web novel’s chapter list. For members-only sites, sign in with Browser, open the chapter list, then choose Use Chapter List.',
              )}
            </p>
            <input
              type='url'
              autoFocus
              dir='ltr'
              className='input eink-bordered placeholder:text-base-content/35 w-full rtl:text-right'
              placeholder='https://example.com/novel'
              value={url}
              disabled={busy}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void fetchToc();
              }}
            />
            {error && <p className='text-error text-sm leading-relaxed'>{error}</p>}
            {busy && listPages.total > 1 && (
              <p className='text-base-content/60 text-sm tabular-nums' role='status'>
                {_('Reading the chapter list, page {{page}} of {{total}}', {
                  page: listPages.done,
                  total: listPages.total,
                })}
              </p>
            )}
            <div className='flex flex-wrap justify-end gap-2 pt-1'>
              <button type='button' className='btn btn-ghost btn-sm eink-bordered' onClick={close}>
                {_('Cancel')}
              </button>
              <button
                type='button'
                className='btn btn-ghost btn-sm eink-bordered'
                onClick={() => void signIn()}
                disabled={busy || !url.trim()}
              >
                {_('Sign in with Browser')}
              </button>
              <button
                type='button'
                className='btn btn-contrast btn-sm'
                onClick={() => void fetchToc()}
                disabled={busy || !url.trim()}
              >
                {busy ? (
                  <span className='loading loading-spinner loading-xs' />
                ) : (
                  <MdMenuBook className='h-4 w-4' />
                )}
                {_('Fetch Chapters')}
              </button>
            </div>
            {!busy && downloads.length > 0 && (
              <section className='flex flex-col gap-2' aria-label={_('Downloads')}>
                <span className='font-medium'>{_('Downloads')}</span>
                {downloads.map(({ job: saved, state, done }) => (
                  <div
                    key={saved.id}
                    className='eink-bordered bg-base-200 flex items-center gap-2 rounded-lg p-3'
                  >
                    <div className='min-w-0 flex-1'>
                      <span className='block truncate text-sm font-medium'>{saved.toc.title}</span>
                      <span className='text-base-content/60 text-xs tabular-nums'>
                        {state === 'ready' ? _('Downloaded') : `${done} / ${saved.links.length}`}
                      </span>
                    </div>
                    <button
                      type='button'
                      className='btn btn-ghost btn-sm eink-bordered'
                      onClick={() => void remove(saved.id)}
                    >
                      {_('Discard')}
                    </button>
                    <button
                      type='button'
                      className='btn btn-contrast btn-sm'
                      onClick={() => {
                        if (state === 'paused') resume(saved.id);
                        openDownload(saved.id);
                      }}
                    >
                      {state === 'paused' ? _('Resume') : _('Open')}
                    </button>
                  </div>
                ))}
              </section>
            )}
            {!busy && !update && openBook && novels.length > 0 && (
              <section className='flex flex-col gap-2' aria-label={_('Your Web Novels')}>
                <span className='font-medium'>{_('Your Web Novels')}</span>
                {novels.map((book) => (
                  <div
                    key={book.hash}
                    className='eink-bordered bg-base-200 flex items-center gap-2 rounded-lg p-3'
                  >
                    <span className='min-w-0 flex-1 truncate text-sm font-medium'>
                      {formatTitle(book.title)}
                    </span>
                    <button
                      type='button'
                      className='btn btn-contrast btn-sm'
                      onClick={() => void startUpdate(book)}
                    >
                      {_('Update Chapters')}
                    </button>
                  </div>
                ))}
              </section>
            )}
          </>
        )}

        {phase === 'preview' && toc && (
          <>
            <div className='eink-bordered bg-base-200 flex flex-col gap-1 rounded-lg p-3'>
              <span className='truncate font-medium'>{update ? bookTitle : toc.title}</span>
              {!update && toc.author && (
                <span className='text-base-content/60 truncate text-sm'>{toc.author}</span>
              )}
              <span className='text-base-content/60 text-sm'>
                {update
                  ? _('{{count}} new chapters', { count: chapters.length - update.gaps })
                  : _('{{count}} chapters', { count: chapters.length })}
              </span>
              {update && update.gaps > 0 && (
                <span className='text-base-content/60 text-sm'>
                  {_('{{count}} missing chapters to try again', { count: update.gaps })}
                </span>
              )}
            </div>
            {onShelf && openBook && (
              <div className='eink-bordered bg-base-200 flex items-center gap-3 rounded-lg p-3'>
                <span className='min-w-0 flex-1 text-sm'>
                  {_('This novel is on your shelf. Update it to keep your place and notes.')}
                </span>
                <button
                  type='button'
                  className='btn btn-contrast btn-sm'
                  onClick={() => void startUpdate(onShelf)}
                  disabled={busy}
                >
                  {_('Update Chapters')}
                </button>
              </div>
            )}
            {!update && (
              <div className='flex flex-col gap-1.5'>
                <label className='text-base-content/70 text-xs' htmlFor='novel-book-title'>
                  {_('Book title')}
                </label>
                <input
                  id='novel-book-title'
                  type='text'
                  className='input eink-bordered w-full'
                  value={bookTitle}
                  onChange={(e) => {
                    setBookTitle(e.target.value);
                    setTitleEdited(true);
                  }}
                />
              </div>
            )}
            {(!update || update.record.drawnCover) && (
              <NovelCoverPicker
                key={sourceUrl}
                urls={toc.coverUrls ?? (toc.coverUrl ? [toc.coverUrl] : [])}
                referer={sourceUrl}
                onChange={setCover}
              />
            )}
            {chapters.length > 0 && (
              <>
                <ChapterRange
                  selected={selectedChapterIndexes}
                  count={chapters.length}
                  fixedStart={!!update}
                  onChange={updateChapterSelection}
                />
                <div className='flex items-center justify-between gap-3'>
                  <span className='text-base-content/60 text-sm' aria-live='polite'>
                    {_('{{n}} selected', { n: selectedChapterIndexes.size })}
                  </span>
                  {!update && (
                    <button
                      type='button'
                      className='btn btn-ghost btn-xs eink-bordered touch-target'
                      onClick={() => {
                        updateChapterSelection(
                          allChaptersSelected
                            ? new Set()
                            : new Set(chapters.map((_, index) => index)),
                        );
                      }}
                    >
                      {allChaptersSelected ? _('Deselect all') : _('Select all')}
                    </button>
                  )}
                </div>
                <ChapterChecklist
                  chapters={chapters}
                  selected={selectedChapterIndexes}
                  readOnly={!!update}
                  onChange={updateChapterSelection}
                />
                {speedPicker}
              </>
            )}
            {error && <p className='text-error text-sm leading-relaxed'>{error}</p>}
            <div className='flex justify-end gap-2 pt-1'>
              <button
                type='button'
                className='btn btn-ghost btn-sm eink-bordered'
                onClick={() => {
                  setError(null);
                  setPhase('url');
                }}
              >
                {_('Back')}
              </button>
              <button
                type='button'
                className='btn btn-contrast btn-sm'
                onClick={() => void startDownload()}
                disabled={
                  !bookTitle.trim() ||
                  (selectedChapterIndexes.size === 0 && !(update && !chapters.length && cover))
                }
              >
                <MdMenuBook className='h-4 w-4' />
                {update ? _('Add to Book') : _('Download')}
              </button>
            </div>
          </>
        )}

        {phase === 'review' && job && (
          <>
            <NovelReview
              chapters={downloaded}
              lines={adLines}
              removed={removedLines}
              onRemovedChange={setRemovedLines}
            />
            {error && <p className='text-error text-sm leading-relaxed'>{error}</p>}
            <div className='flex flex-wrap justify-end gap-2 pt-1'>
              {downloaded.some(({ html }) => html === null) && (
                <button
                  type='button'
                  className='btn btn-ghost btn-sm eink-bordered'
                  onClick={() => {
                    openDownload(job.id);
                    resume(job.id);
                  }}
                >
                  {_('Try Missing Again')}
                </button>
              )}
              <button
                type='button'
                className='btn btn-contrast btn-sm'
                onClick={() => void save(job, downloaded, removedLines)}
              >
                <MdMenuBook className='h-4 w-4' />
                {isUpdate ? _('Add to Book') : _('Import')}
              </button>
            </div>
          </>
        )}

        {phase === 'saving' && (
          <p className='flex items-center justify-center gap-3 py-10' role='status'>
            <span className='loading loading-spinner loading-sm' />
            {_('Preparing your book…')}
          </p>
        )}

        {phase === 'download' && current && (
          <div className='flex flex-col gap-6 py-4'>
            <div className='flex items-start gap-4'>
              <MdMenuBook
                aria-hidden='true'
                className='text-base-content/70 mt-1 h-8 w-8 shrink-0'
              />
              <div className='min-w-0 space-y-1'>
                <p className='break-words text-lg font-semibold leading-snug'>
                  {current.job.toc.title}
                </p>
                <p className='text-base-content/60 text-sm'>
                  {current.state === 'paused'
                    ? _('Paused')
                    : current.state === 'waiting'
                      ? _('Waiting for the download before it')
                      : stuck
                        ? _('Downloaded')
                        : _('Downloading chapters…')}
                </p>
              </div>
            </div>
            <div className='space-y-3'>
              <div className='flex justify-between gap-4 text-sm tabular-nums' role='status'>
                <span className='text-base-content/70'>
                  {progress.done} / {progress.total}
                </span>
                <span className='font-medium'>{percent}%</span>
              </div>
              <progress
                aria-label={_('Downloading chapters…')}
                className='progress eink-bordered block h-2 w-full'
                value={progress.done}
                max={progress.total || 1}
              />
              <p className='text-base-content/60 text-sm leading-relaxed'>
                {current.state === 'paused'
                  ? _('The chapters so far are kept. You can go on any time.')
                  : stuck
                    ? _('The book could not be made. The chapters are kept.')
                    : progress.done === progress.total
                      ? _('Preparing your book…')
                      : canFetchInBackground() && !current.job.renderChapters
                        ? _('You can close this, read another book or turn the screen off.')
                        : _('You can close this and read another book. Keep the app open.')}
                {current.state === 'downloading' && !!current.minutesLeft && (
                  <> {_('About {{count}} minutes left.', { count: current.minutesLeft })}</>
                )}
              </p>
              {downloadError && (
                <p className='text-error text-sm leading-relaxed'>{downloadError}</p>
              )}
            </div>
            {!stuck && speedPicker}
            <div className='flex flex-wrap justify-center gap-2'>
              {stuck ? (
                <>
                  <button
                    type='button'
                    className='btn btn-ghost eink-bordered min-h-11 px-6'
                    onClick={() => void remove(current.job.id).then(close)}
                  >
                    {_('Discard')}
                  </button>
                  <button
                    type='button'
                    className='btn btn-contrast min-h-11 px-6'
                    onClick={() => tryAgain(current.job)}
                  >
                    {_('Try Again')}
                  </button>
                </>
              ) : current.state === 'paused' ? (
                <>
                  {progress.done > 0 && (
                    <button
                      type='button'
                      className='btn btn-ghost eink-bordered min-h-11 px-5'
                      onClick={() => void review(current.job)}
                    >
                      {_('Import What Is Here')}
                    </button>
                  )}
                  <button
                    type='button'
                    className='btn btn-contrast min-h-11 px-6'
                    onClick={() => resume(current.job.id)}
                  >
                    {_('Resume')}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type='button'
                    className='btn btn-ghost eink-bordered min-h-11 px-6'
                    onClick={() => pause(current.job.id)}
                  >
                    {_('Pause')}
                  </button>
                  <button type='button' className='btn btn-contrast min-h-11 px-6' onClick={close}>
                    {_('Go On in the Background')}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
};

export default ImportNovelDialog;
