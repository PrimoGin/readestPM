import React, { useEffect, useRef } from 'react';
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock';
import { useTranslation } from '@/hooks/useTranslation';
import { canFetchInBackground, novelNoticeOpened } from '@/services/novel/backgroundPages';
import { useNovelDownloads } from '@/services/novel/novelDownloads';
import './pm.css';

// The web novel that is downloading, above the bookshelf.
const NovelBar: React.FC<{ onOpen: (id: string) => void }> = ({ onOpen }) => {
  const _ = useTranslation();
  const { downloads, load } = useNovelDownloads();
  useEffect(() => void load(), [load]);
  const opener = useRef(onOpen);
  opener.current = onOpen;
  // A tap on the notice of a finished download opens that novel.
  useEffect(() => {
    const look = () => {
      if (document.hidden) return;
      void novelNoticeOpened().then(async (id) => {
        if (!id) return;
        await load();
        opener.current(id);
      });
    };
    look();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [load]);
  const active = downloads.find(({ state }) => state === 'downloading');
  // Without the app's own fetching, a phone whose screen goes off also cuts
  // the download.
  useScreenWakeLock(!!active && !canFetchInBackground(), true);
  const shown = active ?? downloads.find(({ state }) => state === 'ready') ?? downloads[0];
  if (!shown) return null;

  const { job, state, done } = shown;
  const share = done / Math.max(1, job.links.length);
  const status =
    state === 'ready'
      ? _('Downloaded, tap to import')
      : state === 'paused'
        ? _('Paused at {{done}} of {{total}}', { done, total: job.links.length })
        : state === 'waiting'
          ? _('Waiting')
          : _('Downloading {{done}} of {{total}}', { done, total: job.links.length });
  const others = downloads.length - 1;
  return (
    <div className='pm px-4 pb-2 pt-1'>
      <button
        type='button'
        className='pm-card block w-full px-4 py-2.5 text-start'
        onClick={() => onOpen(job.id)}
      >
        <span className='flex items-baseline gap-3'>
          <b className='min-w-0 flex-1 truncate'>{job.toc.title}</b>
          {others > 0 && <small>{_('{{count}} more', { count: others })}</small>}
        </span>
        <small className='block tabular-nums' role='status'>
          {status}
        </small>
        <span className='pm-bar mt-2' style={{ height: 5 }}>
          <span
            style={{
              width: `${share * 100}%`,
              background:
                state === 'ready' ? 'var(--ok)' : state === 'paused' ? 'var(--warm)' : undefined,
            }}
          />
        </span>
      </button>
    </div>
  );
};

export default NovelBar;
