// readestPM: the "Mine" tab of the online audiobooks dialog, as on MeloPlay:
// books being listened to, books with chapters on this device, and the books
// marked with a heart.

import React, { useEffect, useMemo, useState } from 'react';
import { MdChevronRight, MdDownloadDone, MdFavorite, MdPlayArrow } from 'react-icons/md';
import { useTranslation } from '@/hooks/useTranslation';
import { isOfflineCapable } from '@/services/opds/openOpdsAudiobook';
import { useLibraryStore } from '@/store/libraryStore';
import type { Book } from '@/types/book';
import { type DownloadedBook, listDownloadedBooks, OFFLINE_ROOT } from './audioOffline';
import { type FavoriteAudiobook, toggleFavorite, useFavorites } from './audioFavorites';
import { filesPlace } from './filesPlace';
import { downloadedRows, listeningNow, megabytes } from './myAudiobookRows';
import { sayTimeSpent } from './timeLeft';

interface Props {
  /** Opens the archive.org item's page in the dialog. */
  onOpen: (item: FavoriteAudiobook) => void;
  /** Plays a bookshelf book in the player. */
  onPlay: (hash: string) => void;
  /** archive.org's cover of the item, for books with no cover of their own. */
  renderCover: (id: string, className: string) => React.ReactNode;
}

const Heading: React.FC<{ title: string; aside?: string }> = ({ title, aside }) => (
  <div className='mt-1 flex items-baseline justify-between gap-3'>
    <h3 className='text-lg font-bold'>{title}</h3>
    {aside && <small>{aside}</small>}
  </div>
);

const Empty: React.FC<{ text: string }> = ({ text }) => (
  <p className='pm-card px-4 py-3 text-sm' style={{ color: 'var(--soft)' }}>
    {text}
  </p>
);

const MyAudiobooks: React.FC<Props> = ({ onOpen, onPlay, renderCover }) => {
  const _ = useTranslation();
  const library = useLibraryStore((state) => state.library);
  const favorites = useFavorites();
  const listening = useMemo(() => listeningNow(library), [library]);
  const offline = isOfflineCapable();
  const [downloaded, setDownloaded] = useState<ReadonlyMap<string, DownloadedBook> | null>(null);

  useEffect(() => {
    if (!offline) return;
    let live = true;
    listDownloadedBooks()
      .then((found) => live && setDownloaded(found))
      .catch((error) => {
        console.warn('[pm-audio] downloads not listed', error);
        if (live) setDownloaded(new Map());
      });
    return () => {
      live = false;
    };
  }, [offline]);

  const rows = useMemo(
    () => (downloaded ? downloadedRows(library, downloaded) : []),
    [library, downloaded],
  );

  // After a restart a book without a cover still has the address of one.
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const cover = (book: Book, id: string, className: string) => {
    const url = book.coverImageUrl;
    return url && !broken.has(url) ? (
      <img
        src={url}
        alt=''
        className={`${className} object-cover`}
        style={{ boxShadow: 'inset 0 0 0 1px var(--line)' }}
        onError={() => setBroken((before) => new Set(before).add(url))}
      />
    ) : (
      renderCover(id, className)
    );
  };

  return (
    <>
      <Heading title={_('Listening now')} />
      {listening.length === 0 ? (
        <Empty text={_('Books you start listening to show here.')} />
      ) : (
        <ul className='-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1'>
          {listening.map(({ book, id, position, duration, chapter, chapters }) => (
            <li key={book.hash} className='w-[85%] max-w-[320px] shrink-0 snap-start'>
              <button
                type='button'
                className='pm-card flex w-full gap-3 p-3 text-start'
                onClick={() => onPlay(book.hash)}
              >
                {cover(book, id, 'h-24 w-[72px] shrink-0 rounded-xl')}
                <span className='flex min-w-0 flex-1 flex-col'>
                  <b className='line-clamp-2 leading-snug'>{book.title}</b>
                  {book.author && <small className='line-clamp-1 block'>{book.author}</small>}
                  <small className='mt-1 block'>
                    {chapter !== null &&
                      `${_('Chapter {{index}}/{{total}}', { index: chapter + 1, total: chapters })} · `}
                    {_('{{time}} left', { time: sayTimeSpent(_, duration - position) })}
                  </small>
                  <span className='mt-auto flex items-center gap-3 pt-2'>
                    <span
                      className='h-1.5 flex-1 overflow-hidden rounded-full'
                      style={{ background: 'var(--track)' }}
                    >
                      <span
                        className='block h-full rounded-full'
                        style={{
                          width: `${Math.min(100, (position / duration) * 100)}%`,
                          background: 'var(--accent)',
                        }}
                      />
                    </span>
                    <span
                      className='grid h-9 w-9 shrink-0 place-items-center rounded-full'
                      style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                    >
                      <MdPlayArrow aria-hidden='true' className='h-6 w-6' />
                    </span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {offline && (
        <>
          <Heading title={_('Downloaded to this phone')} />
          {downloaded === null ? (
            <span className='loading loading-spinner mx-auto' />
          ) : rows.length === 0 ? (
            <Empty
              text={_(
                'Chapters you download in the player show here, to listen without a connection.',
              )}
            />
          ) : (
            <ul className='pm-card flex flex-col px-3'>
              {rows.map(({ book, id, count, chapters, size }, i) => (
                <li
                  key={book.hash}
                  style={i > 0 ? { borderTop: '1px solid var(--line)' } : undefined}
                >
                  <button
                    type='button'
                    className='flex w-full items-center gap-3 py-2.5 text-start'
                    onClick={() => onOpen({ id, title: book.title, creator: book.author ?? '' })}
                  >
                    {cover(book, id, 'h-14 w-11 shrink-0 rounded-lg')}
                    <span className='min-w-0 flex-1'>
                      <b className='line-clamp-1 leading-snug'>{book.title}</b>
                      <small className='block'>
                        {_('{{count}}/{{total}} chapters', { count, total: chapters })} ·{' '}
                        {megabytes(size)}
                      </small>
                    </span>
                    {count >= chapters && (
                      <MdDownloadDone
                        aria-label={_('All chapters downloaded')}
                        className='h-5 w-5 shrink-0'
                        style={{ color: 'var(--accent)' }}
                      />
                    )}
                    <MdChevronRight
                      aria-hidden='true'
                      className='h-6 w-6 shrink-0 rtl:-scale-x-100'
                      style={{ color: 'var(--faint)' }}
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {rows.length > 0 && (
            <small className='-mt-1 block px-1'>
              {_('The files are in {{place}}, and play without a connection', {
                place: filesPlace(OFFLINE_ROOT),
              })}
            </small>
          )}
        </>
      )}

      <Heading
        title={_('Favorites')}
        aside={favorites.length > 0 ? _('{{count}} books', { count: favorites.length }) : undefined}
      />
      {favorites.length === 0 ? (
        <Empty text={_('Tap ♥ on a book’s page to keep it here.')} />
      ) : (
        <ul className='grid grid-cols-3 gap-3'>
          {favorites.map((item) => (
            <li key={item.id} className='relative'>
              <button
                type='button'
                className='flex w-full flex-col gap-1.5 text-start'
                onClick={() => onOpen(item)}
              >
                {renderCover(item.id, 'aspect-[3/4] w-full rounded-xl')}
                <b className='line-clamp-2 text-sm leading-snug'>{item.title}</b>
              </button>
              <button
                type='button'
                className='absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full shadow'
                style={{ background: 'var(--surface)', color: 'var(--pm-heart, #E8667A)' }}
                aria-label={_('Remove from favorites')}
                onClick={() => toggleFavorite(item)}
              >
                <MdFavorite aria-hidden='true' className='h-5 w-5' />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

export default MyAudiobooks;
