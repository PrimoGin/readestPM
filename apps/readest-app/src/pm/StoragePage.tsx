import { invoke } from '@tauri-apps/api/core';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { ttsSessionManager } from '@/services/tts/TTSSessionManager';
import { ttsDownloadManager } from '@/services/tts/ttsDownloadManager';
import { VIENEU_MODELS, type VieneuModel } from '@/services/tts/vieneu';
import { useBookDataStore } from '@/store/bookDataStore';
import { useLibraryStore } from '@/store/libraryStore';
import { useReaderStore } from '@/store/readerStore';
import { useVieneuStore } from '@/store/vieneuStore';
import { markBookDeleted } from '@/utils/book';
import { isDownloadingInto } from '@/utils/transfer';
import { askInApp } from './askInApp';
import { isOfflineBusy, resetOffline } from './audioOffline';
import { isStoreBusy } from './bookStore/sync';
import { useExportQueue } from './exportQueue';
import { filesPlace } from './filesPlace';
import {
  formatBytes,
  LASTING_GROUPS,
  type MusicFile,
  scanStorage,
  STORAGE_GROUPS,
  type StorageActions,
  type StorageGroup,
  type StorageItem,
  StorageRemoveError,
} from './storage';
import { BigButton, CheckMark, StrokeIcon } from './ui';

const MUSIC_FOLDER = 'readestPM';

const bridge = <T,>(command: string, payload?: object) =>
  invoke<T>(`plugin:native-bridge|${command}`, payload ? { payload } : undefined);

// Sums what is known; an unmeasured item adds nothing.
const sum = (items: StorageItem[]) => items.reduce((total, { bytes }) => total + (bytes ?? 0), 0);

const StoragePage: React.FC = () => {
  const _ = useTranslation();
  const { appService, envConfig } = useEnv();
  const [items, setItems] = useState<StorageItem[] | null>(null);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState<ReadonlySet<StorageGroup>>(new Set());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const actions = useMemo<StorageActions | null>(() => {
    if (!appService) return null;
    return {
      removeTTS: async (hash) => {
        await ttsDownloadManager.removeBook(hash).catch(() => {});
        await ttsSessionManager.stopBook(hash).catch(() => {});
        await appService.deleteDir(`tts-cache/${hash}`, 'Cache', true);
      },
      removeEntry: (path, base, isDir) =>
        isDir ? appService.deleteDir(path, base, true) : appService.deleteFile(path, base),
      clearWebCache: async () => {
        await bridge('clear_web_cache');
      },
      removeExport: (id) => useExportQueue.getState().remove(id),
      removeVoice: (model) => useVieneuStore.getState().remove(model),
      removeBook: async (book) => {
        await appService.deleteBook(book, 'purge');
        markBookDeleted(book, Date.now(), false);
        await useLibraryStore.getState().updateBook(envConfig, book);
        useBookDataStore.getState().clearBookData(book.hash);
      },
      removeMusic: (ids) =>
        bridge<{ deleted: number; failed: number }>('delete_music_files', { ids }),
    };
  }, [appService, envConfig]);

  const scan = useCallback(async () => {
    if (!appService || !actions) return;
    const vieneu = useVieneuStore.getState();
    await vieneu.refresh().catch(() => {});
    const models = useVieneuStore.getState().models;
    const voices = VIENEU_MODELS.filter((model) => models?.[model].installed).map(
      (model: VieneuModel) => ({ model, bytes: models![model].bytes }),
    );
    const found = await scanStorage({
      appService,
      books: useLibraryStore.getState().library,
      openHashes: new Set(useReaderStore.getState().bookKeys.map((key) => key.split('-')[0]!)),
      isBusy: (name) => isDownloadingInto(name) || isOfflineBusy(name) || isStoreBusy(name),
      voices,
      exports: useExportQueue.getState().entries,
      listMusic: async () =>
        (await bridge<{ files: MusicFile[] }>('list_music_files', { folder: MUSIC_FOLDER })).files,
      actions,
    });
    setItems(found);
    setTicked(new Set(found.filter((item) => item.ticked).map(({ key }) => key)));
  }, [appService, actions]);

  useEffect(() => {
    const stop = useExportQueue.getState().watch();
    // The queue answers first, so finished exports are known to the scan.
    const timer = setTimeout(() => void scan(), 300);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [scan]);

  const groupTitle: Record<StorageGroup, string> = {
    tts: _('Read Aloud audio kept for each book'),
    update: _('Downloaded app updates'),
    temp: _('Temporary files'),
    exports: _('Finished MP3 exports in the list'),
    chapters: _('Downloaded audiobook chapters'),
    voices: _('Offline voices'),
    books: _('Downloaded books and novels'),
    music: _('Exported MP3s in {{place}}', { place: filesPlace('readestPM') }),
  };
  const groupDetail: Record<StorageGroup, string> = {
    tts: _('Made again when you listen'),
    update: _('No longer needed once installed'),
    temp: _('Shared and imported files, covers, translations, the browser’s cache'),
    exports: _('Only the list; the MP3 files stay'),
    chapters: _('In {{place}}, for each book; they stream again', {
      place: filesPlace('readestPM/Sách nói'),
    }),
    voices: _('Download again to use them; back them up first in Voices'),
    books: _('Leave the library with their notes and progress'),
    music: _('The files themselves, for each book'),
  };
  const tempName: Record<string, string> = {
    web: _('Browser cache of the novel sites'),
    covers: _('Small covers of the library'),
    translations: _('Translations kept for books'),
    other: _('Other temporary files'),
  };
  const voiceName: Record<string, string> = {
    nano: _('Light voices'),
    turbo: _('Heavy voices'),
    zero: 'ZeroTTS',
  };
  const nameOf = (item: StorageItem) => {
    switch (item.group) {
      case 'temp':
        return tempName[item.name] ?? item.name;
      case 'voices':
        return voiceName[item.name] ?? item.name;
      case 'tts':
        return item.name || _('A book no longer in the library');
      default:
        return item.name;
    }
  };
  const detailOf = (item: StorageItem) =>
    [
      item.count !== undefined &&
        (item.group === 'music'
          ? _('{{count}} files', { count: item.count })
          : _('{{count}} chapters', { count: item.count })),
      formatBytes(item.bytes),
      item.inUse && _('Open in the reader'),
    ]
      .filter(Boolean)
      .join(' · ');

  const chosen = (items ?? []).filter(({ key }) => ticked.has(key));
  const flip = (keys: string[], on: boolean) =>
    setTicked((before) => {
      const next = new Set(before);
      for (const key of keys) {
        if (on) next.add(key);
        else next.delete(key);
      }
      return next;
    });

  const remove = async () => {
    if (!chosen.length || busy) return;
    const groups = STORAGE_GROUPS.filter((group) => chosen.some((item) => item.group === group));
    const lasting = groups.filter((group) => LASTING_GROUPS.has(group));
    const lines = groups.map((group) => {
      const these = chosen.filter((item) => item.group === group);
      return `• ${groupTitle[group]}: ${these.length} (${formatBytes(sum(these))})`;
    });
    const question = [
      _('Delete these to free {{size}}?', { size: formatBytes(sum(chosen)) }),
      ...lines,
      ...(lasting.length
        ? [
            '',
            _('{{groups}} cannot be brought back once deleted.', {
              groups: lasting.map((group) => groupTitle[group]).join(', '),
            }),
          ]
        : []),
    ].join('\n');
    // eslint-disable-next-line no-alert
    if (!(await (askInApp(question) ?? Promise.resolve(window.confirm(question))))) return;

    setBusy(true);
    setResult(null);
    let freed = 0;
    let failed = 0;
    let kept = 0;
    for (const item of chosen) {
      try {
        await item.remove();
        freed += item.bytes ?? 0;
      } catch (error) {
        if (error instanceof StorageRemoveError) kept += error.failed;
        else failed++;
      }
      // The player looks its downloads up again, also when only some went.
      if (item.group === 'chapters') resetOffline();
    }
    setResult(
      [
        _('Freed {{size}}.', { size: formatBytes(freed) }),
        failed > 0 && _('{{count}} items could not be deleted.', { count: failed }),
        kept > 0 &&
          _(
            '{{count}} MP3 files were saved before the app was reinstalled; delete them in the Files app.',
            { count: kept },
          ),
      ]
        .filter(Boolean)
        .join(' '),
    );
    await scan();
    setBusy(false);
  };

  if (!items) {
    return (
      <div className='pm-card flex items-center gap-3 p-4'>
        <span className='loading loading-spinner loading-sm' />
        <span>{_('Measuring what the app keeps…')}</span>
      </div>
    );
  }

  return (
    <>
      <div className='pm-card p-4'>
        <b className='block text-2xl'>{formatBytes(sum(items))}</b>
        <small className='block'>{_('Kept by readestPM on this phone')}</small>
        {result && <p className='pm-small mt-2'>{result}</p>}
      </div>

      {STORAGE_GROUPS.map((group) => {
        const these = items.filter((item) => item.group === group);
        if (!these.length) return null;
        const keys = these.map(({ key }) => key);
        const all = keys.every((key) => ticked.has(key));
        const some = keys.filter((key) => ticked.has(key)).length;
        const expanded = open.has(group);
        return (
          <div key={group} className='pm-card overflow-hidden'>
            <div className='pm-row py-2.5 pe-2 ps-1'>
              <button
                type='button'
                className='flex shrink-0 items-center p-2'
                aria-pressed={all}
                aria-label={groupTitle[group]}
                onClick={() => flip(keys, !all)}
              >
                <CheckMark />
              </button>
              <button
                type='button'
                className='flex min-w-0 flex-1 items-center gap-2 text-start'
                aria-expanded={expanded}
                onClick={() =>
                  setOpen((before) => {
                    const next = new Set(before);
                    if (!next.delete(group)) next.add(group);
                    return next;
                  })
                }
              >
                <span className='min-w-0 flex-1'>
                  <b className='block'>{groupTitle[group]}</b>
                  <small className='block'>
                    {[
                      formatBytes(sum(these)),
                      _('{{some}} of {{count}} chosen', { some, count: these.length }),
                    ].join(' · ')}
                  </small>
                  <small className='block opacity-80'>{groupDetail[group]}</small>
                </span>
                <span className={expanded ? 'rotate-90' : 'rtl:-scale-x-100'}>
                  <StrokeIcon name='next' />
                </span>
              </button>
            </div>
            {expanded &&
              these.map((item) => (
                <button
                  key={item.key}
                  type='button'
                  className='flex w-full items-center gap-3 py-2.5 pe-4 ps-6 text-start'
                  style={{ borderTop: '1px solid var(--line)' }}
                  aria-pressed={ticked.has(item.key)}
                  onClick={() => flip([item.key], !ticked.has(item.key))}
                >
                  <CheckMark />
                  <span className='min-w-0 flex-1'>
                    <span className='block truncate font-semibold'>{nameOf(item)}</span>
                    <small className='block'>{detailOf(item)}</small>
                  </span>
                </button>
              ))}
          </div>
        );
      })}

      <BigButton
        label={
          chosen.length
            ? _('Delete {{count}} items', { count: chosen.length })
            : _('Choose what to delete')
        }
        detail={chosen.length ? _('Frees {{size}}', { size: formatBytes(sum(chosen)) }) : undefined}
        progress={busy ? 0.5 : null}
        disabled={!chosen.length || busy}
        onClick={() => void remove()}
      />
    </>
  );
};

export default StoragePage;
