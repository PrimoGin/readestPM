import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import {
  MdArrowBack,
  MdBookmarkAdd,
  MdCheck,
  MdDownload,
  MdFavorite,
  MdFavoriteBorder,
  MdHeadphones,
  MdPlayArrow,
  MdTune,
} from 'react-icons/md';
import Dialog from '@/components/Dialog';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { isTauriAppPlatform } from '@/services/environment';
import {
  isOfflineCapable,
  playChapterIfOpen,
  startAtChapter,
} from '@/services/opds/openOpdsAudiobook';
import { makeOpdsAudioFilePath, opdsAudioIdentity } from '@/services/opds/audiobook';
import { applyOPDSCover } from '@/services/opds/cover';
import { useLibraryStore } from '@/store/libraryStore';
import type { Book } from '@/types/book';
import { eventDispatcher } from '@/utils/event';
import { md5 } from '@/utils/md5';
import {
  ARCHIVE_CATALOG,
  type ArchiveBook,
  type ArchiveFormat,
  type ArchiveItem,
  type ArchiveSort,
  archiveCoverUrl,
  archiveItemUrl,
  archiveMetadataUrl,
  archiveSearchUrl,
  PAGE_SIZE,
  parseArchiveBook,
  parseArchiveSearch,
  savedArchiveIds,
  isVietnameseLiterature,
  trackStart,
} from './archive';
import { archiveCover, useArchiveCover } from './archiveCover';
import { markArchiveCoverDone } from './archiveCoverRefresh';
import { downloadChapters, ensureOffline, loadOffline, useOffline } from './audioOffline';
import { toggleFavorite, useFavorites } from './audioFavorites';
import MyAudiobooks from './MyAudiobooks';
import { chapterAt } from './myAudiobookRows';
import './pm.css';

const getJson = async (url: string): Promise<unknown> => {
  const response = await (isTauriAppPlatform() ? tauriFetch : fetch)(url, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

const openOutside = (url: string) => {
  if (isTauriAppPlatform()) {
    void import('@tauri-apps/plugin-opener').then(({ openUrl }) => openUrl(url));
  } else {
    window.open(url, '_blank', 'noopener');
  }
};

const clock = (seconds: number) => {
  const s = Math.round(seconds);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
};

const hours = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
};

// The choices kept between visits.
interface Options {
  view: 'grid' | 'list';
  sort: ArchiveSort;
  format: ArchiveFormat;
}
const OPTIONS_KEY = 'pmArchiveOptions';
const loadOptions = (): Options => {
  const fallback: Options = { view: 'grid', sort: 'downloads', format: 'all' };
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? '{}') };
  } catch {
    return fallback;
  }
};

const CHAPTERS_PER_PAGE = 50;

// What the dialog showed, kept while the app runs: the player's back button
// returns to the library, which opens the dialog again where it was.
const kept = {
  words: '',
  searched: '',
  items: [] as ArchiveItem[],
  total: 0,
  page: 1,
  book: null as ArchiveBook | null,
  chapterPage: 0,
  // Where the list was scrolled to when the book was opened.
  listTop: 0,
  reopen: false,
  tab: 'explore' as 'explore' | 'mine',
};

const NEXT_COUNT = 5;

/** True once after Listen: the library opens the dialog again on its return. */
export const takeAudiobooksReturn = () => {
  const reopen = kept.reopen;
  kept.reopen = false;
  return reopen;
};

// The source, said plainly wherever these books show.
const Notice: React.FC = () => {
  const _ = useTranslation();
  return (
    <p
      className='rounded-xl px-3.5 py-2.5 text-xs leading-relaxed'
      style={{ background: 'var(--control)', color: 'var(--soft)' }}
    >
      {_(
        'Source: Internet Archive (archive.org). These audiobooks are free and uploaded by its users, and may not be licensed. readestPM only finds and plays them from archive.org; it keeps no copies and takes no responsibility for them.',
      )}
    </p>
  );
};

// A cover, or a headphones sign when the item has none.
const Cover: React.FC<{ id: string; className?: string }> = ({ id, className }) => {
  const cover = useArchiveCover(id);
  return (
    <span
      className={`relative grid place-items-center overflow-hidden ${className ?? ''}`}
      style={{
        background: 'linear-gradient(150deg, var(--control), var(--surface))',
        boxShadow: 'inset 0 0 0 1px var(--line)',
      }}
    >
      {cover ? (
        <img src={cover} alt='' className='h-full w-full object-contain' />
      ) : cover === null ? (
        <MdHeadphones
          aria-hidden='true'
          className='absolute inset-0 m-auto h-[45%] w-[45%]'
          style={{ color: 'var(--accent)' }}
        />
      ) : (
        <span className='loading loading-spinner loading-sm opacity-40' />
      )}
    </span>
  );
};

const Choices = <T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) => (
  <div>
    <b className='block text-sm' style={{ color: 'var(--soft)' }}>
      {label}
    </b>
    <div className='pm-choices'>
      {options.map(([v, text]) => (
        <button
          key={v}
          type='button'
          className='pm-chip'
          aria-pressed={v === value}
          onClick={() => onChange(v)}
        >
          {text}
        </button>
      ))}
    </div>
  </div>
);

/** Audiobooks from the Internet Archive, played in Readest's audiobook player. */
const AudiobooksDialog: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const _ = useTranslation();
  const router = useRouter();
  const { appService } = useEnv();
  const [options, setOptions] = useState<Options>(loadOptions);
  const [tuning, setTuning] = useState(false);
  const [words, setWords] = useState(kept.words);
  const [searched, setSearched] = useState(kept.searched);
  const [items, setItems] = useState<ArchiveItem[]>(kept.items);
  const [total, setTotal] = useState(kept.total);
  const [page, setPage] = useState(kept.page);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [book, setBook] = useState<ArchiveBook | null>(kept.book);
  const [chapterPage, setChapterPage] = useState(kept.chapterPage);
  const [opening, setOpening] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [tab, setTab] = useState(kept.tab);
  const bodyRef = useRef<HTMLDivElement>(null);
  const scroller = () => bodyRef.current?.closest('.overflow-y-auto') ?? null;
  const favorites = useFavorites();
  const offlineCapable = isOfflineCapable();
  const library = useLibraryStore((state) => state.library);
  const saved = useMemo(() => savedArchiveIds(library), [library]);

  // Only the last search asked for shows: an earlier one can answer later.
  const asked = useRef(0);
  const search = useCallback(
    async (query: string, opts: Options, at: number) => {
      const turn = ++asked.current;
      setLoading(true);
      setError(null);
      try {
        const found = parseArchiveSearch(
          await getJson(archiveSearchUrl(query, opts.sort, at, opts.format)),
        );
        if (turn !== asked.current) return;
        setItems((before) => (at === 1 ? found.items : [...before, ...found.items]));
        setTotal(found.total);
        setPage(at);
        setSearched(query);
      } catch (e) {
        if (turn !== asked.current) return;
        setError(_('Could not reach archive.org: {{error}}', { error: String(e) }));
      } finally {
        if (turn === asked.current) setLoading(false);
      }
    },
    [_],
  );

  // Suggestions, Vietnamese audiobooks, the first time the dialog opens.
  useEffect(() => {
    if (!isOpen || items.length > 0 || loading) return;
    void search('', options, 1);
  }, [isOpen]);

  useEffect(() => {
    Object.assign(kept, { words, searched, items, total, page, book, chapterPage, tab });
  }, [words, searched, items, total, page, book, chapterPage, tab]);

  // The list and a book share one scroller: a book opens at its top, and the
  // list comes back where it was.
  const lastBook = useRef(book);
  useLayoutEffect(() => {
    if (lastBook.current === book) return;
    lastBook.current = book;
    const box = scroller();
    if (box) box.scrollTop = book ? 0 : kept.listTop;
  }, [book]);

  // The book on the page as the bookshelf knows it, and its downloads.
  const bookHash = useMemo(
    () => (book ? md5(opdsAudioIdentity(ARCHIVE_CATALOG, book.tracks)) : null),
    [book],
  );
  useEffect(() => {
    if (book && bookHash && offlineCapable) ensureOffline(bookHash, book.title, book.tracks);
  }, [book, bookHash, offlineCapable]);
  const offline = useOffline(bookHash);
  const downloading = offline.active !== null || offline.queued.length > 0;

  const change = (next: Partial<Options>) => {
    const merged = { ...options, ...next };
    setOptions(merged);
    try {
      localStorage.setItem(OPTIONS_KEY, JSON.stringify(merged));
    } catch {
      // Kept for this visit only.
    }
    if (next.sort || next.format) void search(searched, merged, 1);
  };

  const open = async (item: ArchiveItem) => {
    setOpening(item.id);
    setError(null);
    try {
      const found = parseArchiveBook(
        item.id,
        await getJson(archiveMetadataUrl(item.id)),
        options.format,
      );
      if (found.tracks.length === 0) {
        setError(_('This item has no MP3 files to play'));
      } else {
        kept.listTop = scroller()?.scrollTop ?? 0;
        setChapterPage(0);
        setBook(found);
      }
    } catch (e) {
      setError(_('Could not reach archive.org: {{error}}', { error: String(e) }));
    } finally {
      setOpening(null);
    }
  };

  // The same kind of book an OPDS catalog's audio entry makes: nothing is
  // downloaded, the player streams the files and keeps the listening place.
  // From a chapter, the place is set to where that chapter starts.
  // Puts the book on the bookshelf, in the Audiobooks row, and returns its
  // hash. From a chapter, the listening place is set to where it starts.
  const addToLibrary = async (chosen: ArchiveBook, chapter: number | null) => {
    if (!appService) throw new Error('no app service');
    const { title, creator: author, tracks } = chosen;
    const hash = md5(opdsAudioIdentity(ARCHIVE_CATALOG, tracks));
    const { library, setLibrary } = useLibraryStore.getState();
    const now = Date.now();
    const found = library.find((b) => b.hash === hash);
    let row = found;
    let next = library;
    // A book removed from the library keeps its row, marked deleted: it
    // comes back as new, or it plays but never shows on the shelf.
    if (!row || row.deletedAt) {
      row = {
        ...row,
        hash,
        format: 'OPDSAUDIO',
        filePath: makeOpdsAudioFilePath({ catalogId: ARCHIVE_CATALOG, title, author, tracks }),
        title,
        author,
        sourceTitle: title,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      try {
        // Not archive.org's sound-wave drawing: no cover is better than that.
        if (chosen.image) {
          await applyOPDSCover({ appService, book: row, coverUrl: chosen.image });
        } else if (await archiveCover(chosen.id)) {
          await applyOPDSCover({ appService, book: row, coverUrl: archiveCoverUrl(chosen.id) });
        }
      } catch (coverError) {
        console.warn('archive.org cover not applied', coverError);
      }
      // Its cover is already the best there is (archiveCoverRefresh.ts).
      markArchiveCoverDone(chosen.id);
      // The shelf as it is now: books may have come while the cover did.
      next = [row, ...useLibraryStore.getState().library.filter((b) => b.hash !== hash)];
    }
    const start = chapter === null ? null : trackStart(tracks, chapter);
    if (start !== null && chosen.seconds) {
      const progress: [number, number] = [Math.round(start), Math.round(chosen.seconds)];
      const updated: Book = { ...row, progress, updatedAt: now };
      next = next.map((b) => (b.hash === hash ? updated : b));
    }
    if (next !== library) {
      setLibrary(next);
      await appService.saveLibraryBooks(next);
    }
    return hash;
  };

  const listen = async (chosen: ArchiveBook, chapter: number) => {
    if (!appService || starting) return;
    setStarting(true);
    try {
      const hash = await addToLibrary(chosen, chapter);
      if (!(await playChapterIfOpen(hash, chapter))) startAtChapter(hash, chapter);
      kept.reopen = true;
      onClose();
      router.push(`/player?id=${hash}`);
    } catch (e) {
      eventDispatcher.dispatch('toast', {
        type: 'error',
        message: _('Failed to start playback') + `:\n${e instanceof Error ? e.message : e}`,
      });
    } finally {
      setStarting(false);
    }
  };

  // From "Mine": a book on the bookshelf plays where it was left.
  const play = (hash: string) => {
    kept.reopen = true;
    onClose();
    router.push(`/player?id=${hash}`);
  };

  // The next chapters from where the book was left, onto this phone. The book
  // goes on the bookshelf first: the player finds its downloads from there.
  const downloadNext = async (chosen: ArchiveBook) => {
    if (!appService || downloading) return;
    try {
      const hash = await addToLibrary(chosen, null);
      const done = await loadOffline(hash, chosen.title, chosen.tracks);
      const row = useLibraryStore.getState().library.find((b) => b.hash === hash);
      const from = chapterAt(chosen.tracks, row?.progress?.[0] ?? 0) ?? 0;
      const next: number[] = [];
      for (let i = from; i < chosen.tracks.length && next.length < NEXT_COUNT; i++) {
        if (!done.has(i)) next.push(i);
      }
      if (next.length === 0) {
        eventDispatcher.dispatch('toast', {
          type: 'info',
          message: _('These chapters are already on this phone'),
        });
        return;
      }
      await downloadChapters(appService, hash, next);
    } catch (e) {
      eventDispatcher.dispatch('toast', {
        type: 'error',
        message: _('Could not download the chapter: {{error}}', { error: String(e) }),
      });
    }
  };

  // Saving keeps the dialog open: the book waits in the Audiobooks row.
  const save = async (chosen: ArchiveBook) => {
    await addToLibrary(chosen, null);
    eventDispatcher.dispatch('toast', { type: 'info', message: _('Saved to your bookshelf') });
  };

  const saveBook = async (chosen: ArchiveBook) => {
    if (saving) return;
    setSaving(chosen.id);
    try {
      await save(chosen);
    } catch (e) {
      setError(_('Could not save: {{error}}', { error: String(e) }));
    } finally {
      setSaving(null);
    }
  };

  // From the results: the chapters are fetched first, as when the book opens.
  const saveItem = async (item: ArchiveItem) => {
    if (saving) return;
    setSaving(item.id);
    setError(null);
    try {
      const found = parseArchiveBook(
        item.id,
        await getJson(archiveMetadataUrl(item.id)),
        options.format,
      );
      if (found.tracks.length === 0) {
        setError(_('This item has no MP3 files to play'));
      } else {
        await save(found);
      }
    } catch (e) {
      setError(_('Could not save: {{error}}', { error: String(e) }));
    } finally {
      setSaving(null);
    }
  };

  const saveMark = (item: ArchiveItem, className: string) => {
    const { id } = item;
    const isSaved = saved.has(id);
    return (
      <button
        type='button'
        className={`grid place-items-center rounded-full ${className}`}
        style={isSaved ? accent : { background: 'var(--surface)', color: 'var(--ink)' }}
        aria-label={isSaved ? _('On your bookshelf') : _('Save to your bookshelf')}
        aria-pressed={isSaved}
        disabled={isSaved || saving !== null}
        onClick={() => void saveItem(item)}
      >
        {saving === id ? (
          <span className='loading loading-spinner loading-xs' />
        ) : isSaved ? (
          <MdCheck aria-hidden='true' className='h-5 w-5' />
        ) : (
          <MdBookmarkAdd aria-hidden='true' className='h-5 w-5' />
        )}
      </button>
    );
  };

  const chapters = book?.tracks ?? [];
  const pages = Math.ceil(chapters.length / CHAPTERS_PER_PAGE);
  const shown = chapters.slice(
    chapterPage * CHAPTERS_PER_PAGE,
    (chapterPage + 1) * CHAPTERS_PER_PAGE,
  );
  const accent = { background: 'var(--accent)', color: 'var(--on-accent)' };
  // The suggestions are Vietnamese literature only, as MeloPlay's are.
  const visible = searched ? items : items.filter(isVietnameseLiterature);

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      onBack={book ? () => setBook(null) : undefined}
      title={_('Online Audiobooks')}
      boxClassName='sm:w-[560px]! sm:max-w-[560px]! sm:h-auto! sm:max-h-[85vh]!'
    >
      <div ref={bodyRef} className='pm flex flex-col gap-3.5 pb-6 pt-1'>
        {book ? (
          <>
            <button type='button' className='pm-button self-start' onClick={() => setBook(null)}>
              <MdArrowBack aria-hidden='true' className='h-5 w-5 rtl:-scale-x-100' />
              {_('Back')}
            </button>
            <div className='flex gap-3.5'>
              <Cover id={book.id} className='h-32 w-32 shrink-0 rounded-2xl' />
              <div className='min-w-0 self-center'>
                <h3 className='text-lg font-bold leading-snug'>{book.title}</h3>
                {book.creator && <small className='block'>{book.creator}</small>}
                <small className='mt-1 block'>
                  {_('{{count}} chapters', { count: book.tracks.length })}
                  {book.seconds ? ` · ${hours(book.seconds)}` : ''}
                </small>
              </div>
            </div>
            <button
              type='button'
              className='pm-button w-full'
              style={accent}
              disabled={starting}
              onClick={() => void listen(book, 0)}
            >
              {starting ? (
                <span className='loading loading-spinner loading-sm' />
              ) : (
                <MdPlayArrow aria-hidden='true' className='h-6 w-6' />
              )}
              {_('Play from the first chapter')}
            </button>
            <div className={`grid gap-2 ${offlineCapable ? 'grid-cols-3' : 'grid-cols-2'}`}>
              {(() => {
                const loved = favorites.some((f) => f.id === book.id);
                return (
                  <button
                    type='button'
                    className='pm-button h-auto! flex-col gap-1 py-2.5 text-xs'
                    aria-pressed={loved}
                    style={
                      loved ? { boxShadow: 'inset 0 0 0 2px var(--pm-heart, #E8667A)' } : undefined
                    }
                    onClick={() =>
                      toggleFavorite({ id: book.id, title: book.title, creator: book.creator })
                    }
                  >
                    {loved ? (
                      <MdFavorite
                        aria-hidden='true'
                        className='h-6 w-6'
                        style={{ color: 'var(--pm-heart, #E8667A)' }}
                      />
                    ) : (
                      <MdFavoriteBorder aria-hidden='true' className='h-6 w-6' />
                    )}
                    {_('Favorite')}
                  </button>
                );
              })()}
              {saved.has(book.id) ? (
                <button
                  type='button'
                  className='pm-button h-auto! flex-col gap-1 py-2.5 text-xs'
                  disabled
                >
                  <MdCheck
                    aria-hidden='true'
                    className='h-6 w-6'
                    style={{ color: 'var(--accent)' }}
                  />
                  {_('On your bookshelf')}
                </button>
              ) : (
                <button
                  type='button'
                  className='pm-button h-auto! flex-col gap-1 py-2.5 text-xs'
                  disabled={saving !== null || starting}
                  onClick={() => void saveBook(book)}
                >
                  {saving === book.id ? (
                    <span className='loading loading-spinner loading-sm' />
                  ) : (
                    <MdBookmarkAdd aria-hidden='true' className='h-6 w-6' />
                  )}
                  {_('Save to your bookshelf')}
                </button>
              )}
              {offlineCapable && (
                <button
                  type='button'
                  className='pm-button h-auto! flex-col gap-1 py-2.5 text-xs'
                  disabled={downloading || saving !== null || starting}
                  onClick={() => void downloadNext(book)}
                >
                  {downloading ? (
                    <span className='loading loading-spinner loading-sm' />
                  ) : (
                    <MdDownload
                      aria-hidden='true'
                      className='h-6 w-6'
                      style={{ color: 'var(--accent)' }}
                    />
                  )}
                  {downloading
                    ? _('Downloading, {{count}} left', {
                        count: offline.queued.length + (offline.active ? 1 : 0),
                      })
                    : _('Download {{count}} chapters', { count: NEXT_COUNT })}
                </button>
              )}
            </div>
            {book.description && (
              <p
                className='line-clamp-4 whitespace-pre-line text-sm'
                style={{ color: 'var(--soft)' }}
              >
                {book.description}
              </p>
            )}
            <Notice />
            {pages > 1 && (
              // In a box of its own: ThemedPickers opens the one select a tap's box holds,
              // and the back button and chapters share the page's box.
              <div>
                <select
                  className='pm-input'
                  aria-label={_('Chapters')}
                  value={chapterPage}
                  onChange={(e) => setChapterPage(Number(e.target.value))}
                >
                  {Array.from({ length: pages }, (_unused, i) => (
                    <option key={i} value={i}>
                      {_('Chapters {{from}} – {{to}} / {{total}}', {
                        from: i * CHAPTERS_PER_PAGE + 1,
                        to: Math.min((i + 1) * CHAPTERS_PER_PAGE, chapters.length),
                        total: chapters.length,
                      })}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <ol className='flex flex-col gap-2'>
              {shown.map((track, i) => {
                const index = chapterPage * CHAPTERS_PER_PAGE + i;
                return (
                  <li key={track.href}>
                    <button
                      type='button'
                      className='pm-card flex w-full items-center gap-3 px-4 py-3 text-start'
                      disabled={starting}
                      onClick={() => void listen(book, index)}
                    >
                      <span className='min-w-0 flex-1'>
                        <b className='block break-words leading-snug'>
                          {index + 1}. {track.title}
                        </b>
                        {track.duration || offline.done.has(index) ? (
                          <small className='flex items-center gap-1.5'>
                            {track.duration ? clock(track.duration) : null}
                            {offline.done.has(index) && (
                              <MdCheck
                                aria-label={_('On this phone')}
                                className='h-4 w-4'
                                style={{ color: 'var(--accent)' }}
                              />
                            )}
                          </small>
                        ) : null}
                      </span>
                      <MdPlayArrow
                        aria-hidden='true'
                        className='h-6 w-6 shrink-0'
                        style={{ color: 'var(--accent)' }}
                      />
                    </button>
                  </li>
                );
              })}
            </ol>
            <button
              type='button'
              className='pm-button'
              onClick={() => openOutside(archiveItemUrl(book.id))}
            >
              {_('Open on archive.org')}
            </button>
          </>
        ) : (
          <>
            <div className='pm-card grid grid-cols-2 gap-1 p-1' role='tablist'>
              {(
                [
                  ['explore', _('Explore')],
                  ['mine', _('Mine')],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type='button'
                  role='tab'
                  aria-selected={tab === value}
                  className='rounded-full py-2 text-sm font-semibold'
                  style={tab === value ? accent : { color: 'var(--soft)' }}
                  onClick={() => setTab(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            {tab === 'mine' ? (
              <MyAudiobooks
                onOpen={(item) => void open({ ...item, downloads: 0, language: '' })}
                onPlay={play}
                renderCover={(id, className) => <Cover id={id} className={className} />}
              />
            ) : (
              <>
                <form
                  className='flex gap-2'
                  onSubmit={(e) => {
                    e.preventDefault();
                    void search(words, options, 1);
                  }}
                >
                  <input
                    type='search'
                    className='pm-input flex-1'
                    aria-label={_('Book or author')}
                    placeholder={_('Book or author, e.g. Nam Cao')}
                    value={words}
                    onChange={(e) => setWords(e.target.value)}
                  />
                  <button type='submit' className='pm-button' disabled={loading}>
                    {_('Search')}
                  </button>
                  <button
                    type='button'
                    className='pm-button'
                    aria-label={_('Customize')}
                    aria-expanded={tuning}
                    onClick={() => setTuning(!tuning)}
                    style={tuning ? accent : undefined}
                  >
                    <MdTune aria-hidden='true' className='h-5 w-5' />
                  </button>
                </form>
                {tuning && (
                  <div className='pm-card px-4 pt-3.5'>
                    <Choices
                      label={_('Display')}
                      value={options.view}
                      options={[
                        ['grid', _('Grid')],
                        ['list', _('List')],
                      ]}
                      onChange={(view) => change({ view })}
                    />
                    <Choices
                      label={_('Sort by')}
                      value={options.sort}
                      options={[
                        ['downloads', _('Most downloaded')],
                        ['newest', _('Newest')],
                        ['oldest', _('Oldest')],
                        ['az', 'A → Z'],
                        ['za', 'Z → A'],
                      ]}
                      onChange={(sort) => change({ sort })}
                    />
                    <Choices
                      label={_('Audio format')}
                      value={options.format}
                      options={[
                        ['all', _('All')],
                        ['mp3', 'MP3'],
                        ['ogg', 'OGG'],
                      ]}
                      onChange={(format) => change({ format })}
                    />
                  </div>
                )}
                <Notice />
                <h3 className='text-lg font-bold'>
                  {searched ? _('Results for “{{words}}”', { words: searched }) : _('Suggestions')}
                </h3>
                {options.view === 'grid' ? (
                  <ul className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
                    {visible.map((item) => (
                      <li key={item.id} className='relative'>
                        <button
                          type='button'
                          className='pm-card flex h-full w-full flex-col gap-2 p-2 text-start'
                          disabled={opening !== null}
                          onClick={() => void open(item)}
                        >
                          <span className='relative block'>
                            <Cover id={item.id} className='aspect-square w-full rounded-xl' />
                            {opening === item.id && (
                              <span className='absolute inset-0 grid place-items-center rounded-xl bg-black/40'>
                                <span className='loading loading-spinner' />
                              </span>
                            )}
                          </span>
                          <span className='px-1 pb-1'>
                            <b className='line-clamp-2 text-sm leading-snug'>{item.title}</b>
                            {item.creator && (
                              <small className='line-clamp-1 block'>{item.creator}</small>
                            )}
                          </span>
                        </button>
                        {saveMark(item, 'absolute right-3.5 top-3.5 h-9 w-9 shadow')}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className='flex flex-col gap-2'>
                    {visible.map((item) => (
                      <li key={item.id} className='relative'>
                        <button
                          type='button'
                          className='pm-card flex w-full items-center gap-3 p-2 pe-14 text-start'
                          disabled={opening !== null}
                          onClick={() => void open(item)}
                        >
                          <Cover id={item.id} className='h-16 w-16 shrink-0 rounded-lg' />
                          <span className='min-w-0 flex-1'>
                            <b className='line-clamp-2 text-sm leading-snug'>{item.title}</b>
                            {item.creator && (
                              <small className='line-clamp-1 block'>{item.creator}</small>
                            )}
                          </span>
                          {opening === item.id && (
                            <span className='loading loading-spinner loading-sm' />
                          )}
                        </button>
                        {saveMark(item, 'absolute end-3 top-1/2 h-9 w-9 -translate-y-1/2')}
                      </li>
                    ))}
                  </ul>
                )}
                {loading && <span className='loading loading-spinner mx-auto' />}
                {!loading && visible.length === 0 && !error && (
                  <small>{_('No audiobooks found')}</small>
                )}
                {!loading && items.length < total && items.length >= page * PAGE_SIZE && (
                  <button
                    type='button'
                    className='pm-button'
                    onClick={() => void search(searched, options, page + 1)}
                  >
                    {_('Show more')}
                  </button>
                )}
              </>
            )}
          </>
        )}
        {error && (
          <p role='alert' className='text-error text-sm leading-relaxed'>
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
};

export default AudiobooksDialog;
