// readestPM: the player's download buttons for a streamed audiobook's
// chapters (see audioOffline.ts).

import { useEffect } from 'react';
import { MdDownload, MdDownloadDone, MdSchedule } from 'react-icons/md';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { parseOpdsAudioFilePath } from '@/services/opds/audiobook';
import { isOfflineCapable } from '@/services/opds/openOpdsAudiobook';
import { useSettingsStore } from '@/store/settingsStore';
import type { Book } from '@/types/book';
import { eventDispatcher } from '@/utils/event';
import { askInApp } from './askInApp';
import {
  cancelChapter,
  downloadChapters,
  ensureOffline,
  removeChapter,
  useOffline,
} from './audioOffline';

const NEXT_COUNT = 5;

/**
 * Whether this book's chapters can be downloaded: an OPDS audio book, in the
 * Android app, from a catalog that needs no sign-in (its files are fetched
 * as they are, like the player streams them).
 */
export const useCanDownload = (book: Book): boolean => {
  const catalogs = useSettingsStore((state) => state.settings.opdsCatalogs);
  const data = isOfflineCapable() ? parseOpdsAudioFilePath(book.filePath) : null;
  const catalog = data && catalogs?.find((c) => c.id === data.catalogId);
  const can = !!data && data.tracks.length > 1 && !catalog?.username && !catalog?.password;
  // A player kept open from before (or after the Storage page deleted some)
  // has not looked its downloads up.
  useEffect(() => {
    if (!can) return;
    const tracks = parseOpdsAudioFilePath(book.filePath)?.tracks;
    if (tracks) ensureOffline(book.hash, data?.title || book.title, tracks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [can, book.filePath, book.hash, book.title]);
  return can;
};

const useDownload = (hash: string) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  return (indexes: number[]) => {
    if (!appService) return;
    downloadChapters(appService, hash, indexes).catch((error) => {
      eventDispatcher.dispatch('toast', {
        type: 'error',
        message: _('Could not download the chapter: {{error}}', { error: String(error) }),
      });
    });
  };
};

export const DownloadNextButton = ({
  hash,
  from,
  total,
}: {
  hash: string;
  from: number;
  total: number;
}) => {
  const _ = useTranslation();
  const { done } = useOffline(hash);
  const download = useDownload(hash);
  const next: number[] = [];
  for (let i = Math.max(0, from); i < total && next.length < NEXT_COUNT; i++) {
    if (!done.has(i)) next.push(i);
  }
  return (
    <button
      type='button'
      className='btn btn-sm eink-bordered mb-2 self-start'
      disabled={next.length === 0}
      onClick={() => download(next)}
    >
      <MdDownload aria-hidden='true' className='h-4 w-4' />
      {_('Download the next {{count}} chapters', { count: NEXT_COUNT })}
    </button>
  );
};

export const OfflineChapterButton = ({ hash, index }: { hash: string; index: number }) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { done, active, queued } = useOffline(hash);
  const download = useDownload(hash);
  const base = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full';

  if (done.has(index)) {
    return (
      <button
        type='button'
        className={`${base} text-primary`}
        aria-label={_('Downloaded: delete the file')}
        onClick={async () => {
          if (!appService) return;
          const question = _('Delete the downloaded file of this chapter?');
          const yes = await (askInApp(question) ?? appService.ask(question));
          if (!yes) return;
          await removeChapter(hash, index).catch((error) => {
            eventDispatcher.dispatch('toast', {
              type: 'error',
              message: _('Could not delete: {{error}}', { error: String(error) }),
            });
          });
        }}
      >
        <MdDownloadDone aria-hidden='true' className='h-5 w-5' />
      </button>
    );
  }
  if (active?.index === index) {
    return (
      <button
        type='button'
        className={`${base} text-xs tabular-nums`}
        aria-label={_('Downloading: cancel')}
        onClick={() => cancelChapter(hash, index)}
      >
        {active.progress === null ? (
          <span className='loading loading-spinner loading-xs' />
        ) : (
          `${Math.round(active.progress * 100)}%`
        )}
      </button>
    );
  }
  if (queued.includes(index)) {
    return (
      <button
        type='button'
        className={`${base} text-base-content/60`}
        aria-label={_('Waiting to download: cancel')}
        onClick={() => cancelChapter(hash, index)}
      >
        <MdSchedule aria-hidden='true' className='h-5 w-5' />
      </button>
    );
  }
  return (
    <button
      type='button'
      className={`${base} text-base-content/70`}
      aria-label={_('Download this chapter')}
      onClick={() => download([index])}
    >
      <MdDownload aria-hidden='true' className='h-5 w-5' />
    </button>
  );
};
