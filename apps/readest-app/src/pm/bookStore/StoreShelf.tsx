import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { useLongPress } from '@/hooks/useLongPress';
import { useLibraryStore } from '@/store/libraryStore';
import { eventDispatcher } from '@/utils/event';
import { askInApp } from '../askInApp';
import { formatBytes } from '../storage';
import { Chip } from '../ui';
import { type PlaceId, type StoreFile, stemOf } from './place';
import { connectedPlaces, useBookStore } from './storeState';
import { loadStore, matchFiles, removeFromStore, type StoreItem } from './sync';
import { placeName, storeErrorText, useStoreActions, useStoreEnv } from './useStoreActions';

const COLORS = ['#5d6b32', '#7a5230', '#1f6b62', '#7b2f4d', '#37507a', '#a5402f', '#4d3f6b'];
const colorOf = (text: string) =>
  COLORS[[...text].reduce((sum, letter) => sum + letter.codePointAt(0)!, 0) % COLORS.length];

// What the last look showed, so going away and back does not start empty.
const seen: Partial<Record<PlaceId, StoreFile[]>> = {};
let lastPlace: PlaceId | null = null;

const ask = (question: string) =>
  // eslint-disable-next-line no-alert
  askInApp(question) ?? Promise.resolve(window.confirm(question));

const Row: React.FC<{ item: StoreItem; first: boolean; onGet(): void; onHold(): void }> = ({
  item: { file, note, book },
  first,
  onGet,
  onHold,
}) => {
  const _ = useTranslation();
  const job = useBookStore((state) => state.jobs[file.id]);
  const { handlers } = useLongPress({ onLongPress: onHold, suppressTouchContextMenu: true });
  const title = note?.title || stemOf(file.path);
  const progress = note?.progress;
  const percent = progress && progress[1] > 0 ? Math.floor((100 * progress[0]) / progress[1]) : 0;
  return (
    <div
      className='flex min-h-[5.25rem] select-none items-center gap-3 py-2.5 [-webkit-touch-callout:none]'
      style={first ? undefined : { borderTop: '1px solid var(--line)' }}
      {...handlers}
    >
      <span
        aria-hidden='true'
        className='pm-plain-cover h-[3.75rem] w-11 shrink-0 rounded-md'
        style={{ background: colorOf(title) }}
      />
      <span className='min-w-0 flex-1'>
        <b className='line-clamp-2 leading-tight'>{title}</b>
        <small className='block truncate'>
          {[
            percent > 0
              ? _('{{percent}}% on {{device}}', { percent, device: note!.device })
              : note
                ? _('Not started')
                : _('Put there by hand'),
            file.size && formatBytes(file.size),
          ]
            .filter(Boolean)
            .join(' · ')}
        </small>
      </span>
      {job ? (
        <span className='shrink-0 text-sm font-bold tabular-nums' role='status'>
          {Math.floor(job.share * 100)}%
        </span>
      ) : book ? (
        <small className='shrink-0 font-semibold'>{_('On this phone')}</small>
      ) : (
        <button
          type='button'
          className='pm-button'
          style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={onGet}
        >
          {_('Get')}
        </button>
      )}
    </div>
  );
};

// What lies in the store, one place at a time.
const StoreShelf: React.FC = () => {
  const _ = useTranslation();
  const env = useStoreEnv();
  const { choices, index, open } = useBookStore();
  const { bring } = useStoreActions();
  const library = useLibraryStore((state) => state.library);
  const places = connectedPlaces(choices);
  const [place, setPlace] = useState<PlaceId | null>(
    lastPlace && places.includes(lastPlace) ? lastPlace : (places[0] ?? null),
  );
  const [files, setFiles] = useState<Partial<Record<PlaceId, StoreFile[]>>>({ ...seen });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [words, setWords] = useState('');

  const load = useCallback(
    async (id: PlaceId) => {
      if (!env) return;
      setLoading(true);
      setError(null);
      try {
        const found = await loadStore(env, id);
        seen[id] = found;
        setFiles((before) => ({ ...before, [id]: found }));
      } catch (failure) {
        console.warn('Store not listed', id, failure);
        setError(storeErrorText(_, id, failure));
      } finally {
        setLoading(false);
      }
    },
    [env, _],
  );

  useEffect(() => {
    lastPlace = place;
    if (place) void load(place);
  }, [place, load]);

  const listed = place ? files[place] : undefined;
  const items = useMemo(
    () => (place && listed ? matchFiles(listed, Object.values(index[place]), library) : []),
    [place, listed, index, library],
  );
  const wanted = words.trim().toLocaleLowerCase();
  const shown = wanted
    ? items.filter(({ file, note }) =>
        `${note?.title ?? ''} ${note?.author ?? ''} ${file.path}`
          .toLocaleLowerCase()
          .includes(wanted),
      )
    : items;
  const away = items.filter(({ book }) => !book).length;

  if (!place) {
    return (
      <div className='pm-card flex flex-col items-start gap-3 p-4'>
        <b>{_('No store connected yet')}</b>
        <small>{_('Connect your NAS or Google Drive once, then books go up and down here.')}</small>
        <button type='button' className='pm-button' onClick={() => open('settings')}>
          {_('Store Settings')}
        </button>
      </div>
    );
  }

  const get = async (item: StoreItem) => {
    if (
      item.other &&
      !(await ask(
        _(
          'Another file of “{{title}}” is on this phone. Getting this one replaces it; your place in it stays.',
          { title: item.other.title },
        ),
      ))
    ) {
      return;
    }
    await bring(place, item);
  };
  const hold = async (item: StoreItem) => {
    const title = item.note?.title || stemOf(item.file.path);
    const question = `${_('Take “{{title}}” out of {{place}}?', {
      title,
      place: placeName(_, place),
    })}\n${item.book ? _('The copy on this phone stays.') : _('This phone has no copy of it.')}`;
    if (!(await ask(question))) return;
    try {
      await removeFromStore(place, item);
      const left = (seen[place] ?? []).filter(({ id }) => id !== item.file.id);
      seen[place] = left;
      setFiles((before) => ({ ...before, [place]: left }));
    } catch (failure) {
      eventDispatcher.dispatch('toast', {
        type: 'error',
        message: storeErrorText(_, place, failure),
        timeout: 6000,
      });
    }
  };

  return (
    <>
      {places.length > 1 && (
        <div className='grid grid-cols-2 gap-2'>
          {places.map((id) => (
            <Chip key={id} on={id === place} onClick={() => setPlace(id)}>
              {placeName(_, id)}
            </Chip>
          ))}
        </div>
      )}
      <div className='flex min-h-11 items-center gap-3'>
        <small className='min-w-0 flex-1'>
          {listed
            ? away
              ? _('{{count}} in the store, {{away}} not on this phone', {
                  count: items.length,
                  away,
                })
              : _('{{count}} in the store, all on this phone', { count: items.length })
            : loading
              ? _('Looking in the store…')
              : ''}
        </small>
        <button
          type='button'
          className='pm-button'
          disabled={loading}
          onClick={() => void load(place)}
        >
          {loading ? <span className='loading loading-spinner loading-sm' /> : _('Look again')}
        </button>
      </div>
      {error && <p className='pm-card p-4 text-sm'>{error}</p>}
      {items.length > 8 && (
        <input
          type='search'
          className='pm-input'
          placeholder={_('Find in the store')}
          aria-label={_('Find in the store')}
          value={words}
          onChange={(event) => setWords(event.target.value)}
        />
      )}
      {shown.length > 0 && (
        <div className='pm-card px-3.5 py-1'>
          {shown.map((item, i) => (
            <Row
              key={item.file.id}
              item={item}
              first={i === 0}
              onGet={() => void get(item)}
              onHold={() => void hold(item)}
            />
          ))}
        </div>
      )}
      {listed && !items.length && !error && (
        <p className='pm-card p-4 text-sm'>
          {_(
            'The store is empty. Send a book from your shelf, or put files into the readestPM folder.',
          )}
        </p>
      )}
      {items.length > 0 && <small>{_('Hold a book to take it out of the store.')}</small>}
    </>
  );
};

export default StoreShelf;
