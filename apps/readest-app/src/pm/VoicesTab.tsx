import clsx from 'clsx';
import React, { useEffect, useMemo, useState } from 'react';
import PlayPauseGlyph from '@/components/lucian/PlayPauseGlyph';
import OfflineVoices from '@/components/tts/OfflineVoices';
import { useEnv } from '@/context/EnvContext';
import { useKeyDownActions } from '@/hooks/useKeyDownActions';
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock';
import { useTranslation } from '@/hooks/useTranslation';
import { useVoicePreview } from '@/hooks/useVoicePreview';
import {
  parseVieneuVoiceId,
  VIENEU_READERS,
  VIENEU_VOICES,
  type VieneuReader,
  vieneuVoiceId,
} from '@/services/tts/providers/vieneu';
import { TTSUtils } from '@/services/tts/TTSUtils';
import type { TTSVoicesGroup } from '@/services/tts/types';
import { VIENEU_MODELS, type VieneuModel, vieneuEngineId } from '@/services/tts/vieneu';
import { useSettingsStore } from '@/store/settingsStore';
import { useVieneuStore } from '@/store/vieneuStore';
import type { Book } from '@/types/book';
import { eventDispatcher } from '@/utils/event';
import { useBookVoices, voiceForBook } from './bookVoices';
import { openBookText } from './bookText';
import { useLookStore } from './lookStore';
import { modelClass, modelLabel } from './modelNames';
import { BigButton, Chip, HeartButton, StrokeIcon } from './ui';

// Text the previews read when there is no book to take a sentence from.
const SAMPLE = 'Xin chào, đây là giọng đọc của tôi. Chúc bạn nghe sách thật vui.';

type Gender = VieneuReader['gender'] | '';

const isFavorite = (favorites: string[], { id, models }: VieneuReader) =>
  models.some((model) =>
    favorites.includes(TTSUtils.favoriteVoiceKey(vieneuEngineId(model), vieneuVoiceId(model, id))),
  );

// A sentence of the book, read once per place in it.
const samples = new Map<string, string>();

const useBookSample = (book: Book | null) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const [sample, setSample] = useState<string | null>(null);
  const hash = book?.hash;
  useEffect(() => {
    setSample(null);
    if (!book || !appService) return;
    const known = samples.get(book.hash);
    if (known) {
      setSample(known);
      return;
    }
    let current = true;
    void (async () => {
      try {
        const { settings } = useSettingsStore.getState();
        const config = await appService.loadBookConfig(book, settings);
        const text = await openBookText(appService, book, settings, (n) =>
          _('Section {{index}}', { index: n }),
        );
        const found = await text.sampleAt(config.location);
        if (!found) return;
        samples.set(book.hash, found);
        if (current) setSample(found);
      } catch (error) {
        console.warn('No sentence to try voices with', error);
      }
    })();
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hash, appService]);
  return sample;
};

// What is downloaded, in one line; everything about it behind "Manage".
const ModelsLine: React.FC<{ onManage: () => void }> = ({ onManage }) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { models, install, cancelInstall } = useVieneuStore();
  const installing = VIENEU_MODELS.find((model) => models?.[model].installing);
  useScreenWakeLock(!!installing, appService?.hasWindow, appService?.isIOSApp);
  if (!models) return null;
  if (!models.turbo.supported) {
    return (
      <div className='pm-card px-4 py-3'>{_('This phone cannot run the offline voices.')}</div>
    );
  }
  const missing = installing ?? VIENEU_MODELS.find((model) => !models[model].installed);
  const megabytes = (bytes: number) => Math.round(bytes / 1_000_000);
  const status = missing && models[missing];
  const title = !missing
    ? _('All voice sets are on this phone')
    : missing === 'nano'
      ? _('Add {{count}} light voices', { count: VIENEU_VOICES.nano.length })
      : missing === 'turbo'
        ? _('Add {{count}} heavy voices', { count: VIENEU_VOICES.turbo.length })
        : _('Add {{count}} ZeroTTS voices', { count: VIENEU_VOICES.zero.length });
  const left = status ? megabytes(status.totalBytes - status.bytes) : 0;
  return (
    <div className='pm-card pm-row py-2 pe-2.5 ps-4'>
      <button type='button' className='min-w-0 flex-1 text-start' onClick={onManage}>
        <b className='block'>{title}</b>
        <small>{status ? `${left} MB · ${_('Manage')}` : _('Reads without internet')}</small>
      </button>
      {missing && status ? (
        <BigButton
          small
          label={
            status.installing
              ? `${Math.floor((status.bytes / status.totalBytes) * 100)}%`
              : status.started
                ? _('Continue')
                : _('Download')
          }
          progress={status.installing ? status.bytes / status.totalBytes : null}
          onClick={() => (status.installing ? cancelInstall(missing) : void install(missing))}
        />
      ) : (
        <button type='button' className='pm-button' onClick={onManage}>
          {_('Manage')}
        </button>
      )}
    </div>
  );
};

const VoicesTab: React.FC<{ books: Book[]; current: Book | null }> = ({ books, current }) => {
  const _ = useTranslation();
  const { look } = useLookStore();
  const { models, refresh } = useVieneuStore();
  const bookVoices = useBookVoices();
  // The book whose voice is being chosen; null for all books.
  const [target, setTarget] = useState<string | null>(current?.hash ?? null);
  const [gender, setGender] = useState<Gender>('');
  const [region, setRegion] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [favorites, setFavorites] = useState(() => TTSUtils.getFavoriteVoices());
  const [fromBook, setFromBook] = useState(true);
  const [managing, setManaging] = useState(false);
  const [shown, setShown] = useState<string | null>(null);

  useEffect(() => {
    void refresh();
    bookVoices.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh]);

  useKeyDownActions({ enabled: managing, onCancel: () => setManaging(false) });

  const book = books.find(({ hash }) => hash === target) ?? null;
  const bookSample = useBookSample(fromBook ? (book ?? current) : null);
  const sample = (fromBook && bookSample) || SAMPLE;
  const preview = useVoicePreview(() => ({ text: sample, lang: 'vi' }));

  const chosen = voiceForBook(bookVoices, target);
  const { model: chosenModel, readerId: chosenReader } = parseVieneuVoiceId(chosen);

  const readers = useMemo(() => {
    const found = VIENEU_READERS.filter(
      (r) =>
        (!gender || r.gender === gender) &&
        (!region || r.region === region) &&
        (!onlyFavorites || isFavorite(favorites, r)),
    );
    if (look.voices === 'card') return found;
    const rank = (r: VieneuReader) =>
      r.id === chosenReader ? 0 : isFavorite(favorites, r) ? 1 : 2;
    return [...found].sort((a, b) => rank(a) - rank(b));
  }, [gender, region, onlyFavorites, favorites, chosenReader, look.voices]);

  if (managing) {
    return (
      <div className='pm-body'>
        <div className='flex items-center gap-2.5'>
          <button
            type='button'
            className='pm-round'
            style={{ background: 'var(--control)' }}
            aria-label={_('Back')}
            onClick={() => setManaging(false)}
          >
            <StrokeIcon name='back' />
          </button>
          <h1>{_('Manage')}</h1>
        </div>
        <div className='pm-card px-4 py-4'>
          <OfflineVoices />
        </div>
      </div>
    );
  }

  const choose = (r: VieneuReader, model: VieneuModel) => {
    if (!models?.[model].installed) {
      eventDispatcher.dispatch('toast', {
        type: 'info',
        message:
          model === 'nano'
            ? _('Download the light voices first')
            : model === 'turbo'
              ? _('Download the heavy voices first')
              : _('Download the ZeroTTS voices first'),
      });
      return;
    }
    bookVoices.setVoice(target, vieneuVoiceId(model, r.id));
  };
  // The model a tap on the name means.
  const usualModel = (r: VieneuReader): VieneuModel =>
    r.models.includes(chosenModel) && models?.[chosenModel].installed
      ? chosenModel
      : (r.models.find((model) => models?.[model].installed) ?? r.models[0]!);

  const toggleFavorite = (r: VieneuReader) => {
    const on = !isFavorite(favorites, r);
    for (const model of r.models) {
      const key = TTSUtils.favoriteVoiceKey(vieneuEngineId(model), vieneuVoiceId(model, r.id));
      if (TTSUtils.getFavoriteVoices().includes(key) !== on) {
        TTSUtils.toggleFavoriteVoice(vieneuEngineId(model), vieneuVoiceId(model, r.id));
      }
    }
    setFavorites(TTSUtils.getFavoriteVoices());
  };

  const playing = (r: VieneuReader) => {
    const model = usualModel(r);
    const group = { engine: vieneuEngineId(model) } as TTSVoicesGroup;
    const voice = VIENEU_VOICES[model].find((v) => v.id === vieneuVoiceId(model, r.id))!;
    return {
      status: preview.statusOf(group, voice),
      toggle: () => {
        if (!models?.[model].installed) choose(r, model);
        else preview.toggle(group, voice);
      },
    };
  };

  const about = (r: VieneuReader) =>
    `${r.gender === 'female' ? _('Female') : _('Male')}, ${_(r.region || r.style)}`;

  const modelButtons = (r: VieneuReader, long = false) =>
    r.models.map((model) => (
      <button
        key={model}
        type='button'
        className={clsx('pm-model', modelClass(model))}
        aria-pressed={r.id === chosenReader && model === chosenModel}
        onClick={() => choose(r, model)}
      >
        {modelLabel(_, model, long)}
      </button>
    ));

  const playButton = (r: VieneuReader) => {
    const { status, toggle } = playing(r);
    return (
      <button
        type='button'
        className='pm-face'
        style={{
          background:
            r.gender === 'female' ? 'var(--pm-female, #ffd9b0)' : 'var(--pm-male, #bfe3f2)',
        }}
        aria-label={status ? _('Stop') : _('Listen to {{name}}', { name: r.name })}
        onClick={toggle}
      >
        {status === 'loading' ? (
          <span className='loading loading-spinner loading-sm' />
        ) : (
          <PlayPauseGlyph playing={status === 'playing'} height={16} />
        )}
      </button>
    );
  };

  const ring = (r: VieneuReader): React.CSSProperties =>
    r.id === chosenReader ? { boxShadow: '0 0 0 2px var(--accent)' } : {};
  const favoriteLabel = (r: VieneuReader) => _('Favorite {{name}}', { name: r.name });

  const at = Math.max(
    0,
    readers.findIndex((r) => r.id === (shown ?? chosenReader)),
  );
  const big = readers[at];
  const step = (by: number) => {
    preview.stop();
    setShown(readers[(at + by + readers.length) % readers.length]!.id);
  };

  const regions = [
    { value: 'Northern', label: _('North') },
    { value: 'Central', label: _('Middle') },
    { value: 'Southern', label: _('South') },
  ];

  return (
    <div className='pm-body'>
      <div className='flex items-center justify-between gap-2.5'>
        <h1>{_('Reading Voices')}</h1>
        <select
          className='pm-select'
          aria-label={_('Which book this voice reads')}
          value={target ?? ''}
          onChange={(event) => setTarget(event.target.value || null)}
        >
          <option value=''>{_('All Books')}</option>
          {books.map(({ hash, title }) => (
            <option key={hash} value={hash}>
              {title}
            </option>
          ))}
        </select>
      </div>
      <ModelsLine onManage={() => setManaging(true)} />
      {target && bookVoices.own[target] && (
        <div className='flex items-center justify-between gap-2 px-1'>
          <small className='min-w-0'>{_('This book has its own voice')}</small>
          <button
            type='button'
            className='min-h-11 shrink-0 text-sm font-bold'
            style={{ color: 'var(--accent)' }}
            onClick={() => bookVoices.clearVoice(target)}
          >
            {_('Use the common voice')}
          </button>
        </div>
      )}
      <div className='pm-scroll' role='group' aria-label={_('Filter voices')}>
        <Chip
          on={!gender && !region && !onlyFavorites}
          onClick={() => {
            setGender('');
            setRegion('');
            setOnlyFavorites(false);
          }}
        >
          {_('All')}
        </Chip>
        <Chip on={onlyFavorites} onClick={() => setOnlyFavorites(!onlyFavorites)}>
          {_('Favorites')}
        </Chip>
        <Chip on={gender === 'male'} onClick={() => setGender(gender === 'male' ? '' : 'male')}>
          {_('Male')}
        </Chip>
        <Chip
          on={gender === 'female'}
          onClick={() => setGender(gender === 'female' ? '' : 'female')}
        >
          {_('Female')}
        </Chip>
        {regions.map(({ value, label }) => (
          <Chip
            key={value}
            on={region === value}
            onClick={() => setRegion(region === value ? '' : value)}
          >
            {label}
          </Chip>
        ))}
      </div>
      <div className='flex items-center gap-2'>
        <div className='pm-small min-w-0 flex-1'>
          <b style={{ color: 'var(--ink)' }}>{_('{{count}} voices', { count: readers.length })}</b>
          {', '}
          {fromBook && bookSample
            ? _('trying them with your book')
            : _('trying them with a sample')}
          <span className='block truncate'>“{sample}”</span>
        </div>
        {(book ?? current) && (
          <button
            type='button'
            className='min-h-11 shrink-0 px-2 text-sm font-bold'
            style={{ color: 'var(--accent)' }}
            onClick={() => {
              preview.stop();
              setFromBook(!fromBook);
            }}
          >
            {_('Change Text')}
          </button>
        )}
      </div>

      {!readers.length && (
        <p className='pm-card px-4 py-6 text-center'>{_('No voices match. Tap “All”.')}</p>
      )}

      {look.voices === 'card' && big && (
        <>
          <div className='pm-panel'>
            <img src={`/pm/${look.bird}.png`} alt='' className='pm-bird' />
            <div className='flex h-6 items-center gap-1'>
              <HeartButton
                label={favoriteLabel(big)}
                on={isFavorite(favorites, big)}
                onClick={() => toggleFavorite(big)}
              />
              <b className='text-sm'>{about(big)}</b>
            </div>
            <span className='pm-title flex min-h-28 items-end'>{big.name}</span>
            <div className='mt-4 flex items-center gap-2.5'>
              <button
                type='button'
                className='pm-round'
                aria-label={_('Previous voice')}
                onClick={() => step(-1)}
              >
                <StrokeIcon name='back' size={22} />
              </button>
              <button
                type='button'
                className='pm-panel-button'
                onClick={() => playing(big).toggle()}
              >
                {playing(big).status === 'loading' ? (
                  <span className='loading loading-spinner loading-sm' />
                ) : (
                  <PlayPauseGlyph playing={playing(big).status === 'playing'} height={17} />
                )}
                {_('Listen')}
              </button>
              <button
                type='button'
                className='pm-round'
                aria-label={_('Next voice')}
                onClick={() => step(1)}
              >
                <StrokeIcon name='next' size={22} />
              </button>
            </div>
          </div>
          <div className='flex gap-2'>{modelButtons(big, true)}</div>
          <div className='flex flex-wrap gap-2'>
            {readers.map((r) => (
              <Chip
                key={r.id}
                on={r.id === big.id}
                onClick={() => {
                  preview.stop();
                  setShown(r.id);
                }}
              >
                {r.name}
              </Chip>
            ))}
          </div>
        </>
      )}

      {look.voices === 'grid' && (
        <div className='grid grid-cols-2 gap-2.5'>
          {readers.map((r) => (
            <div key={r.id} className='pm-card p-3' style={ring(r)}>
              <div className='flex items-center gap-2'>
                {playButton(r)}
                <small className='min-w-0 flex-1 whitespace-nowrap !text-xs leading-snug'>
                  {r.gender === 'female' ? _('Female') : _('Male')}
                  <br />
                  {_(r.region || r.style)}
                </small>
                <span className='-me-2'>
                  <HeartButton
                    label={favoriteLabel(r)}
                    on={isFavorite(favorites, r)}
                    onClick={() => toggleFavorite(r)}
                  />
                </span>
              </div>
              <button
                type='button'
                className='my-2 block min-h-8 w-full text-start text-lg font-bold leading-tight'
                onClick={() => choose(r, usualModel(r))}
              >
                {r.name}
              </button>
              <div className='flex gap-1.5'>{modelButtons(r)}</div>
            </div>
          ))}
        </div>
      )}

      {look.voices === 'rows' && (
        <div className='flex flex-col gap-2'>
          {readers.map((r) => (
            <div key={r.id} className='pm-card flex items-center gap-2 px-3 py-2.5' style={ring(r)}>
              {playButton(r)}
              <button
                type='button'
                className='min-h-12 min-w-0 flex-1 text-start'
                onClick={() => choose(r, usualModel(r))}
              >
                <b className='block text-[0.9375rem] tracking-tight'>{r.name}</b>
                <small className='block truncate'>{about(r)}</small>
              </button>
              <HeartButton
                label={favoriteLabel(r)}
                on={isFavorite(favorites, r)}
                onClick={() => toggleFavorite(r)}
              />
              <span className='flex gap-1.5'>{modelButtons(r)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default VoicesTab;
