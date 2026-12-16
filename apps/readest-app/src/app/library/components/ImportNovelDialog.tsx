'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MdMenuBook } from 'react-icons/md';
import Dialog from '@/components/Dialog';
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock';
import { useTranslation } from '@/hooks/useTranslation';
import type { NovelToc } from '@/services/novel/chapterList';
import { findRepeatedLines, type RepeatedLine } from '@/services/novel/novelClean';
import {
  buildNovel,
  type ChapterKeeper,
  downloadChapters,
  fetchNovelToc,
  isNovelImportCancelled,
  type NovelChapter,
  NovelStoppedError,
} from '@/services/novel/novelImport';
import { type NovelRecord, novelSourceOf } from '@/services/novel/novelRecord';
import {
  chapterKeeper,
  chaptersSoFar,
  listNovelJobs,
  type NovelJob,
  removeNovelJob,
  saveNovelJob,
} from '@/services/novel/novelStore';
import { extendNovel, findNews, readNovelRecord } from '@/services/novel/novelUpdate';
import type { WebBrowserPage } from '@/services/webBrowser/webBrowser';
import { openWebBrowser } from '@/services/webBrowser/webBrowser';
import { getWebBrowserOptions } from '@/services/webBrowser/webBrowserOptions';
import type { Book } from '@/types/book';
import { formatTitle } from '@/utils/book';
import { eventDispatcher } from '@/utils/event';
import { ChapterChecklist, ChapterRange, NovelReview } from './NovelSteps';

interface ImportNovelDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Hand the finished `.epub` to the normal library import path. `book` is
   *  the one on the shelf it takes the place of. */
  onImport: (file: File, book?: Book) => Promise<void>;
  /** Books on the shelf that were made here. */
  novels?: Book[];
  openBook?: (book: Book) => Promise<File>;
  /** Looks for new chapters of this book right away. */
  bookToUpdate?: Book | null;
}

type Phase = 'url' | 'preview' | 'downloading' | 'paused' | 'review' | 'saving';

/** A book that gets its new chapters. */
interface Update {
  book: Book;
  file: File;
  record: NovelRecord;
  /** How many of the listed chapters fill gaps; they come first. */
  gaps: number;
}

// The site has had enough after this many chapters in a row without text.
const STOP_AFTER = 8;

const jobIdOf = (book: Book) => `update:${book.metaHash ?? book.hash}`;

/**
 * Modal for the Library import-menu's "From Web Novel" entry: paste the TOC
 * URL, confirm the detected chapter list (heuristics can misfire — never start
 * a hundreds-of-requests download unconfirmed), download with pauses, then look
 * over missing chapters and ad lines. A book made here can get its new
 * chapters the same way. Tauri-only, like "From Web Browser" — a web build
 * can't fetch cross-origin pages.
 */
const ImportNovelDialog: React.FC<ImportNovelDialogProps> = ({
  isOpen,
  onClose,
  onImport,
  novels = [],
  openBook,
  bookToUpdate,
}) => {
  const _ = useTranslation();
  const [url, setUrl] = useState('');
  const [phase, setPhase] = useState<Phase>('url');
  const [toc, setToc] = useState<NovelToc | null>(null);
  const [sourceUrl, setSourceUrl] = useState('');
  const [renderChapters, setRenderChapters] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [listPages, setListPages] = useState({ done: 0, total: 0 });
  const [minutesLeft, setMinutesLeft] = useState<number | null>(null);
  const [selectedChapterIndexes, setSelectedChapterIndexes] = useState<Set<number>>(
    () => new Set(),
  );
  const [bookTitle, setBookTitle] = useState('');
  const [titleEdited, setTitleEdited] = useState(false);
  const [update, setUpdate] = useState<Update | null>(null);
  const [jobs, setJobs] = useState<Awaited<ReturnType<typeof listNovelJobs>>>([]);
  const [job, setJob] = useState<NovelJob | null>(null);
  const [downloaded, setDownloaded] = useState<NovelChapter[]>([]);
  const [adLines, setAdLines] = useState<RepeatedLine[]>([]);
  const [removedLines, setRemovedLines] = useState<Set<string>>(() => new Set());
  const keeperRef = useRef<{ id: string; keeper: ChapterKeeper } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestRef = useRef(0);
  useScreenWakeLock(isOpen && phase === 'downloading', true);

  const chapters = toc?.chapters ?? [];

  const refreshJobs = () => {
    const request = requestRef.current;
    void listNovelJobs().then((found) => {
      if (request === requestRef.current) setJobs(found);
    });
  };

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
    setProgress({ done: 0, total: 0 });
    setSelectedChapterIndexes(new Set());
    setBookTitle('');
    setTitleEdited(false);
    setUpdate(null);
    setJob(null);
    setDownloaded([]);
    keeperRef.current = null;
    refreshJobs();
    if (bookToUpdate) void startUpdate(bookToUpdate);
    return () => {
      requestRef.current++;
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, bookToUpdate]);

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

  const fetchToc = async (page?: WebBrowserPage, updating: Update | null = update) => {
    const target = page?.url ?? (updating ? updating.record.sourceUrl : url.trim());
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
      const parsed = await fetchNovelToc(target, {
        signal: controller.signal,
        onPage: (done, total) => request === requestRef.current && setListPages({ done, total }),
        ...(page ? { page: { html: page.html, finalUrl: page.url } } : {}),
      });
      if (request !== requestRef.current || controller.signal.aborted) return;
      let listed = parsed;
      if (updating) {
        const news = findNews(updating.record, parsed.chapters);
        if (!news) {
          setError(_('This chapter list has none of the chapters in the book.'));
          return;
        }
        if (!news.added.length && !news.missing.length) {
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
      setRenderChapters(!!page || !!updating?.record.renderChapters);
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
      await fetchToc(undefined, opened);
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
        await fetchToc(result.page);
      }
    } catch (e) {
      if (request === requestRef.current) surfaceError(e);
    } finally {
      if (request === requestRef.current) setBusy(false);
    }
  };

  const startDownload = async () => {
    if (!toc) return;
    const links = toc.chapters.filter((_, index) => selectedChapterIndexes.has(index));
    const title = bookTitle.trim();
    if (links.length === 0 || !title) return;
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
      ...(update && { bookMetaHash: update.book.metaHash ?? update.book.hash }),
    };
    setJob(next);
    await saveNovelJob(next);
    await runJob(next, update);
  };

  const keeperOf = (id: string) => {
    if (keeperRef.current?.id !== id) keeperRef.current = { id, keeper: chapterKeeper(id) };
    return keeperRef.current.keeper;
  };

  const runJob = async (current: NovelJob, updating: Update | null) => {
    const request = ++requestRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    const started = { at: 0, done: 0 };
    setPhase('downloading');
    setError(null);
    setMinutesLeft(null);
    setProgress({ done: 0, total: current.links.length });
    try {
      const result = await downloadChapters(current.links, {
        signal: controller.signal,
        renderChapters: current.renderChapters,
        translate: _,
        stopAfter: STOP_AFTER,
        keeper: keeperOf(current.id),
        onProgress: (done, total) => {
          if (request !== requestRef.current) return;
          setProgress({ done, total });
          const now = Date.now();
          if (!started.at) Object.assign(started, { at: now, done });
          else if (done - started.done >= 5) {
            const each = (now - started.at) / (done - started.done);
            setMinutesLeft(Math.ceil((each * (total - done)) / 60_000));
          }
        },
      });
      if (request !== requestRef.current) return;
      await review(current, updating, result);
    } catch (e) {
      if (request !== requestRef.current) return;
      if (isNovelImportCancelled(e)) {
        setPhase('paused');
      } else if (e instanceof NovelStoppedError) {
        setPhase('paused');
        setError(_('The site stopped sending chapters. Try again later, or import what is here.'));
      } else {
        setPhase('paused');
        surfaceError(e);
      }
    } finally {
      if (request === requestRef.current) abortRef.current = null;
    }
  };

  /** Straight into the library when there is nothing to decide. */
  const review = async (current: NovelJob, updating: Update | null, result: NovelChapter[]) => {
    const texts = result.flatMap(({ html }) => html ?? []);
    if (!texts.length) {
      setPhase('paused');
      setError(_('No chapters could be downloaded.'));
      return;
    }
    const known = new Set(updating?.record.removedLines);
    const lines = findRepeatedLines(texts).filter(({ key }) => !known.has(key));
    const unwanted = new Set(lines.map(({ key }) => key));
    setDownloaded(result);
    setAdLines(lines);
    setRemovedLines(unwanted);
    if (lines.length || texts.length < result.length) setPhase('review');
    else await save(current, updating, result, unwanted);
  };

  const importWhatIsHere = async () => {
    if (!job) return;
    await review(job, update, chaptersSoFar(job.links, await keeperOf(job.id).load()));
  };

  const save = async (
    current: NovelJob,
    updating: Update | null,
    result: NovelChapter[],
    removed: Set<string>,
  ) => {
    setPhase('saving');
    setError(null);
    // Lets the screen change before the work that holds it.
    await new Promise((resolve) => setTimeout(resolve, 30));
    try {
      const options = { removedLines: [...removed], translate: _ };
      const book = updating
        ? await extendNovel(updating.file, result, options)
        : await buildNovel(current.toc, result, current.sourceUrl, {
            ...options,
            identityKey: current.id,
            renderChapters: current.renderChapters,
          });
      await onImport(book.file, updating?.book);
      await removeNovelJob(current.id);
      eventDispatcher.dispatch('toast', {
        type: 'success',
        message: updating
          ? _('{{count}} chapters added', { count: result.filter(({ html }) => html).length })
          : _('Imported “{{title}}”', { title: book.title }),
        timeout: 3000,
      });
      onClose();
    } catch (e) {
      setPhase('review');
      surfaceError(e);
    }
  };

  const resumeJob = async (saved: NovelJob) => {
    setError(null);
    let updating: Update | null = null;
    if (saved.bookMetaHash) {
      const book = novels.find((b) => (b.metaHash ?? b.hash) === saved.bookMetaHash);
      try {
        if (!book) throw new Error(_('This book is no longer on the shelf.'));
        updating = await openUpdate(book);
      } catch (e) {
        surfaceError(e);
        return;
      }
    }
    setUpdate(updating);
    setToc(saved.toc);
    setSourceUrl(saved.sourceUrl);
    setRenderChapters(saved.renderChapters);
    setSelectedChapterIndexes(new Set(saved.links.map((_, index) => index)));
    setBookTitle(saved.toc.title);
    setJob(saved);
    await runJob(saved, updating);
  };

  const discardJob = async (id: string) => {
    await removeNovelJob(id);
    refreshJobs();
  };

  const allChaptersSelected =
    chapters.length > 0 && selectedChapterIndexes.size === chapters.length;
  const onShelf = update
    ? undefined
    : novels.find((book) => toc && sourceUrl && novelSourceOf(book) === sourceUrl);
  const percent = Math.round((progress.done / (progress.total || 1)) * 100);

  return (
    <Dialog
      isOpen={isOpen}
      onClose={close}
      title={update ? _('Update Chapters') : _('Import Web Novel')}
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
            {!busy && jobs.length > 0 && (
              <section className='flex flex-col gap-2' aria-label={_('Unfinished Downloads')}>
                <span className='font-medium'>{_('Unfinished Downloads')}</span>
                {jobs.map((saved) => (
                  <div
                    key={saved.id}
                    className='eink-bordered bg-base-200 flex items-center gap-2 rounded-lg p-3'
                  >
                    <div className='min-w-0 flex-1'>
                      <span className='block truncate text-sm font-medium'>{saved.toc.title}</span>
                      <span className='text-base-content/60 text-xs tabular-nums'>
                        {saved.done} / {saved.links.length}
                      </span>
                    </div>
                    <button
                      type='button'
                      className='btn btn-ghost btn-sm eink-bordered'
                      onClick={() => void discardJob(saved.id)}
                    >
                      {_('Discard')}
                    </button>
                    <button
                      type='button'
                      className='btn btn-contrast btn-sm'
                      onClick={() => void resumeJob(saved)}
                    >
                      {_('Resume')}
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
                      allChaptersSelected ? new Set() : new Set(chapters.map((_, index) => index)),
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
                disabled={selectedChapterIndexes.size === 0 || !bookTitle.trim()}
              >
                <MdMenuBook className='h-4 w-4' />
                {update ? _('Add to Book') : _('Import')}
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
                  onClick={() => void runJob(job, update)}
                >
                  {_('Try Missing Again')}
                </button>
              )}
              <button
                type='button'
                className='btn btn-contrast btn-sm'
                onClick={() => void save(job, update, downloaded, removedLines)}
              >
                <MdMenuBook className='h-4 w-4' />
                {update ? _('Add to Book') : _('Import')}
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

        {(phase === 'downloading' || phase === 'paused') && (
          <div className='flex flex-col gap-8 py-6'>
            <div className='flex items-start gap-4'>
              <MdMenuBook
                aria-hidden='true'
                className='text-base-content/70 mt-1 h-8 w-8 shrink-0'
              />
              <div className='min-w-0 space-y-1'>
                <p className='break-words text-lg font-semibold leading-snug'>{bookTitle}</p>
                <p className='text-base-content/60 text-sm'>
                  {phase === 'paused' ? _('Paused') : _('Downloading chapters…')}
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
                {phase === 'paused'
                  ? _('The chapters so far are kept. You can go on any time.')
                  : progress.done === progress.total
                    ? _('Preparing your book…')
                    : _('Keep this screen open. One chapter about every second.')}
                {phase === 'downloading' && minutesLeft !== null && minutesLeft > 0 && (
                  <> {_('About {{count}} minutes left.', { count: minutesLeft })}</>
                )}
              </p>
              {error && <p className='text-error text-sm leading-relaxed'>{error}</p>}
            </div>
            <div className='flex flex-wrap justify-center gap-2'>
              {phase === 'downloading' ? (
                <button
                  type='button'
                  className='btn btn-ghost eink-bordered min-h-11 px-6'
                  onClick={() => abortRef.current?.abort()}
                >
                  {_('Pause')}
                </button>
              ) : (
                <>
                  {progress.done > 0 && (
                    <button
                      type='button'
                      className='btn btn-ghost eink-bordered min-h-11 px-5'
                      onClick={() => void importWhatIsHere()}
                    >
                      {_('Import What Is Here')}
                    </button>
                  )}
                  <button
                    type='button'
                    className='btn btn-contrast min-h-11 px-6'
                    onClick={() => job && void runJob(job, update)}
                  >
                    {_('Resume')}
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
