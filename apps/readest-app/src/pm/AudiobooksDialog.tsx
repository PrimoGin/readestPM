import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { MdArrowBack, MdHeadphones } from 'react-icons/md';
import Dialog from '@/components/Dialog';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { isTauriAppPlatform } from '@/services/environment';
import { makeOpdsAudioFilePath, opdsAudioIdentity } from '@/services/opds/audiobook';
import { applyOPDSCover } from '@/services/opds/cover';
import { useLibraryStore } from '@/store/libraryStore';
import type { Book } from '@/types/book';
import { eventDispatcher } from '@/utils/event';
import { md5 } from '@/utils/md5';
import {
  ARCHIVE_CATALOG,
  type ArchiveBook,
  type ArchiveItem,
  type ArchiveSort,
  archiveCoverUrl,
  archiveItemUrl,
  archiveMetadataUrl,
  archiveSearchUrl,
  PAGE_SIZE,
  parseArchiveBook,
  parseArchiveSearch,
} from './archive';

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

const hours = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
};

// The source, said plainly wherever these books show.
const Notice: React.FC = () => {
  const _ = useTranslation();
  return (
    <p className='bg-warning/15 text-base-content/80 rounded-lg px-3 py-2 text-xs leading-relaxed'>
      {_(
        'Source: Internet Archive (archive.org). These audiobooks are free and uploaded by its users, and may not be licensed. readestPM only finds and plays them from archive.org; it keeps no copies and takes no responsibility for them.',
      )}
    </p>
  );
};

/** Audiobooks from the Internet Archive, played in Readest's audiobook player. */
const AudiobooksDialog: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const _ = useTranslation();
  const router = useRouter();
  const { appService } = useEnv();
  const [words, setWords] = useState('');
  const [searched, setSearched] = useState('');
  const [sort, setSort] = useState<ArchiveSort>('downloads');
  const [items, setItems] = useState<ArchiveItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [book, setBook] = useState<ArchiveBook | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const search = useCallback(
    async (query: string, order: ArchiveSort, at: number) => {
      setLoading(true);
      setError(null);
      try {
        const found = parseArchiveSearch(await getJson(archiveSearchUrl(query, order, at)));
        setItems((before) => (at === 1 ? found.items : [...before, ...found.items]));
        setTotal(found.total);
        setPage(at);
        setSearched(query);
      } catch (e) {
        setError(_('Could not reach archive.org: {{error}}', { error: String(e) }));
      } finally {
        setLoading(false);
      }
    },
    [_],
  );

  // Vietnamese audiobooks the first time the dialog opens.
  useEffect(() => {
    if (!isOpen || items.length > 0 || loading) return;
    void search('', sort, 1);
  }, [isOpen]);

  const open = async (item: ArchiveItem) => {
    setOpening(item.id);
    setError(null);
    try {
      const found = parseArchiveBook(item.id, await getJson(archiveMetadataUrl(item.id)));
      if (found.tracks.length === 0) {
        setError(_('This item has no MP3 files to play'));
      } else {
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
  const listen = async (chosen: ArchiveBook) => {
    if (!appService || starting) return;
    setStarting(true);
    try {
      const title = chosen.title;
      const author = chosen.creator;
      const tracks = chosen.tracks;
      const hash = md5(opdsAudioIdentity(ARCHIVE_CATALOG, tracks));
      const { library, setLibrary } = useLibraryStore.getState();
      if (!library.find((b) => b.hash === hash)) {
        const now = Date.now();
        const stub: Book = {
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
          await applyOPDSCover({ appService, book: stub, coverUrl: archiveCoverUrl(chosen.id) });
        } catch (coverError) {
          console.warn('archive.org cover not applied', coverError);
        }
        const next = [stub, ...library];
        setLibrary(next);
        await appService.saveLibraryBooks(next);
      }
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

  const sorts: [ArchiveSort, string][] = [
    ['downloads', _('Most downloaded')],
    ['newest', _('Newest')],
    ['oldest', _('Oldest')],
    ['az', 'A → Z'],
  ];

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={_('Online Audiobooks')}
      boxClassName='sm:w-[560px]! sm:max-w-[560px]! sm:h-auto! sm:max-h-[85vh]!'
    >
      <div className='flex flex-col gap-3 pb-6 pt-2'>
        {book ? (
          <>
            <button
              type='button'
              className='btn btn-ghost btn-sm self-start'
              onClick={() => setBook(null)}
            >
              <MdArrowBack aria-hidden='true' className='h-4 w-4 rtl:-scale-x-100' />
              {_('Back')}
            </button>
            <div className='flex gap-3'>
              <img
                src={archiveCoverUrl(book.id)}
                alt=''
                className='bg-base-200 h-32 w-24 shrink-0 rounded-md object-cover'
              />
              <div className='min-w-0'>
                <h3 className='text-base font-semibold leading-snug'>{book.title}</h3>
                {book.creator && <p className='text-base-content/70 text-sm'>{book.creator}</p>}
                <p className='text-base-content/60 mt-1 text-xs'>
                  {_('{{count}} files', { count: book.tracks.length })}
                  {book.seconds ? ` · ${hours(book.seconds)}` : ''}
                </p>
              </div>
            </div>
            {book.description && (
              <p className='text-base-content/70 line-clamp-6 whitespace-pre-line text-sm'>
                {book.description}
              </p>
            )}
            <Notice />
            <div className='flex flex-wrap gap-2'>
              <button
                type='button'
                className='btn btn-contrast'
                disabled={starting}
                onClick={() => void listen(book)}
              >
                {starting ? (
                  <span className='loading loading-spinner loading-sm' />
                ) : (
                  <MdHeadphones aria-hidden='true' className='h-5 w-5' />
                )}
                {_('Listen')}
              </button>
              <button
                type='button'
                className='btn btn-ghost eink-bordered'
                onClick={() => openOutside(archiveItemUrl(book.id))}
              >
                {_('Open on archive.org')}
              </button>
            </div>
          </>
        ) : (
          <>
            <Notice />
            <form
              className='flex gap-2'
              onSubmit={(e) => {
                e.preventDefault();
                void search(words, sort, 1);
              }}
            >
              <input
                type='search'
                className='input eink-bordered min-w-0 flex-1'
                aria-label={_('Book or author')}
                placeholder={_('Book or author, e.g. Nam Cao')}
                value={words}
                onChange={(e) => setWords(e.target.value)}
              />
              <button type='submit' className='btn btn-contrast' disabled={loading}>
                {_('Search')}
              </button>
            </form>
            <div className='flex flex-wrap gap-2'>
              {sorts.map(([value, label]) => (
                <button
                  key={value}
                  type='button'
                  className={`btn btn-sm ${sort === value ? 'btn-primary' : 'btn-ghost eink-bordered'}`}
                  aria-pressed={sort === value}
                  onClick={() => {
                    setSort(value);
                    void search(searched, value, 1);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {!searched && (
              <p className='text-base-content/60 text-xs'>
                {_('Showing Vietnamese audiobooks. Type a book or author to search.')}
              </p>
            )}
            <ul className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type='button'
                    className='flex w-full flex-col gap-1 text-start'
                    disabled={opening !== null}
                    onClick={() => void open(item)}
                  >
                    <span className='bg-base-200 relative block aspect-square w-full overflow-hidden rounded-md'>
                      <img
                        src={archiveCoverUrl(item.id)}
                        alt=''
                        loading='lazy'
                        className='h-full w-full object-cover'
                      />
                      {opening === item.id && (
                        <span className='bg-base-100/60 absolute inset-0 flex items-center justify-center'>
                          <span className='loading loading-spinner' />
                        </span>
                      )}
                    </span>
                    <span className='line-clamp-2 text-sm font-medium leading-snug'>
                      {item.title}
                    </span>
                    {item.creator && (
                      <span className='text-base-content/60 line-clamp-1 text-xs'>
                        {item.creator}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            {loading && <span className='loading loading-spinner mx-auto' />}
            {!loading && items.length === 0 && !error && (
              <p className='text-base-content/60 text-sm'>{_('No audiobooks found')}</p>
            )}
            {!loading && items.length < total && items.length >= page * PAGE_SIZE && (
              <button
                type='button'
                className='btn btn-ghost eink-bordered'
                onClick={() => void search(searched, sort, page + 1)}
              >
                {_('Show more')}
              </button>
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
