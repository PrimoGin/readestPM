import { create } from 'zustand';
import i18n from '@/i18n/i18n';
import { eventDispatcher } from '@/utils/event';
import { stubTranslation as _ } from '@/utils/misc';
import {
  type ChapterKeeper,
  downloadChapters,
  isNovelImportCancelled,
  type NovelChapter,
  NovelStoppedError,
} from './novelImport';
import {
  chapterKeeper,
  chaptersSoFar,
  listNovelJobs,
  type NovelJob,
  removeNovelJob,
  saveNovelJob,
} from './novelStore';
import { canFetchInBackground, type RunStatus, showNovelNotice } from './backgroundPages';
import { resetPace } from './pace';

// Downloads go on while other books are read: they belong to the app, not to
// the dialog that starts them. One runs at a time, the others wait.

export type DownloadState = 'waiting' | 'downloading' | 'paused' | 'ready';

export interface NovelDownload {
  job: NovelJob;
  state: DownloadState;
  done: number;
  minutesLeft: number | null;
  /** An English text to translate. */
  error: string | null;
}

interface NovelDownloadsState {
  downloads: NovelDownload[];
  /** The one whose progress is on screen. */
  watched: string | null;
  watch(id: string | null): void;
  /** Finds what was left unfinished when the app closed. */
  load(): Promise<void>;
  add(job: NovelJob): Promise<void>;
  pause(id: string): void;
  resume(id: string): void;
  remove(id: string): Promise<void>;
  /** What is here, with gaps where a chapter could not be read. */
  chaptersOf(id: string): Promise<NovelChapter[]>;
}

// The site has had enough after this many chapters in a row without text.
const STOP_AFTER = 8;

const keepers = new Map<string, ChapterKeeper>();
const results = new Map<string, NovelChapter[]>();
let running: { id: string; controller: AbortController } | null = null;
let loaded = false;
// Stopped while the screen was off, when the phone cuts the network.
const stoppedUnseen = new Set<string>();

const keeperOf = (id: string) => {
  const keeper = keepers.get(id) ?? chapterKeeper(id);
  keepers.set(id, keeper);
  return keeper;
};

export const useNovelDownloads = create<NovelDownloadsState>((set, get) => {
  const change = (id: string, changes: Partial<NovelDownload>) =>
    set(({ downloads }) => ({
      downloads: downloads.map((d) => (d.job.id === id ? { ...d, ...changes } : d)),
    }));
  const find = (id: string) => get().downloads.find((d) => d.job.id === id);

  const runNext = () => {
    if (running) return;
    const next = get().downloads.find(({ state }) => state === 'waiting');
    if (next) void run(next.job);
  };

  const run = async (job: NovelJob) => {
    const { id, links } = job;
    const controller = new AbortController();
    running = { id, controller };
    resetPace();
    const started = { at: 0, done: 0 };
    // Not after the same novel was started anew.
    const report = (changes: Partial<NovelDownload>) => {
      if (running?.controller === controller) change(id, changes);
    };
    change(id, { state: 'downloading', error: null, minutesLeft: null });
    const title = job.toc.title;
    let toldSlowed = false;
    const onStatus = ({ slowed }: RunStatus) => {
      if (!slowed || toldSlowed) return;
      toldSlowed = true;
      eventDispatcher.dispatch('toast', {
        type: 'info',
        message: i18n.t(
          _('The site could not keep up, so “{{title}}” downloads more slowly now.'),
          {
            title,
          },
        ),
        timeout: 5000,
      });
    };
    const background =
      canFetchInBackground() && !job.renderChapters
        ? {
            id,
            title,
            labels: {
              pause: i18n.t(_('Pause')),
              waiting: i18n.t(_('Waiting for the network')),
              finished: i18n.t(_('Downloaded. Open the app to finish.')),
              stopped: i18n.t(_('Stopped. Open the app to go on.')),
            },
            onStatus,
          }
        : undefined;
    try {
      const chapters = await downloadChapters(links, {
        signal: controller.signal,
        renderChapters: job.renderChapters,
        stopAfter: STOP_AFTER,
        keeper: keeperOf(id),
        background,
        onProgress: (done, total) => {
          const now = Date.now();
          if (!started.at) Object.assign(started, { at: now, done });
          const since = done - started.done;
          report({
            done,
            ...(since >= 5 && {
              minutesLeft: Math.ceil((((now - started.at) / since) * (total - done)) / 60_000),
            }),
          });
        },
      });
      results.set(id, chapters);
      const some = chapters.some(({ html }) => html);
      const missing = chapters.filter(({ html }) => !html).length;
      if (background) {
        void showNovelNotice(
          title,
          !some
            ? i18n.t(_('No chapters could be downloaded.'))
            : missing
              ? i18n.t(_('Done, {{count}} chapters missing. Tap to try them again.'), {
                  count: missing,
                })
              : i18n.t(_('Done. Tap to add it to the bookshelf.')),
          id,
        );
      }
      if (some && get().watched !== id) {
        eventDispatcher.dispatch('toast', {
          type: 'success',
          message: i18n.t(_('“{{title}}” is downloaded. Open it from the bookshelf.'), {
            title: job.toc.title,
          }),
          timeout: 4000,
        });
      }
      report({
        state: some ? 'ready' : 'paused',
        done: links.length,
        error: some ? null : _('No chapters could be downloaded.'),
      });
    } catch (error) {
      if (isNovelImportCancelled(error)) {
        report({ state: 'paused' });
      } else {
        if (document.hidden && !background) stoppedUnseen.add(id);
        report({
          state: 'paused',
          error:
            error instanceof NovelStoppedError
              ? _('The site stopped sending chapters. Try again later, or import what is here.')
              : error instanceof Error
                ? error.message
                : String(error),
        });
      }
    } finally {
      if (running?.controller === controller) running = null;
      runNext();
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      for (const id of stoppedUnseen) get().resume(id);
      stoppedUnseen.clear();
    });
  }

  return {
    downloads: [],
    watched: null,
    watch: (watched) => set({ watched }),
    load: async () => {
      if (loaded) return;
      loaded = true;
      const found = await listNovelJobs();
      set(({ downloads }) => ({
        downloads: [
          ...downloads,
          ...found
            .filter(({ id }) => !downloads.some((d) => d.job.id === id))
            .map(({ done, ...job }) => ({
              job,
              state: done >= job.links.length ? ('ready' as const) : ('paused' as const),
              done,
              minutesLeft: null,
              error: null,
            })),
        ],
      }));
    },
    add: async (job) => {
      results.delete(job.id);
      const fresh: NovelDownload = {
        job,
        state: 'waiting',
        done: 0,
        minutesLeft: null,
        error: null,
      };
      if (running?.id === job.id) {
        running.controller.abort();
        running = null;
      }
      set(({ downloads }) => ({
        downloads: [...downloads.filter((d) => d.job.id !== job.id), fresh],
      }));
      await saveNovelJob(job);
      runNext();
    },
    pause: (id) => {
      stoppedUnseen.delete(id);
      if (running?.id === id) running.controller.abort();
      else change(id, { state: 'paused' });
    },
    resume: (id) => {
      const download = find(id);
      if (!download || download.state === 'downloading') return;
      results.delete(id);
      change(id, { state: 'waiting', error: null });
      runNext();
    },
    remove: async (id) => {
      stoppedUnseen.delete(id);
      if (running?.id === id) {
        running.controller.abort();
        running = null;
      }
      set(({ downloads }) => ({ downloads: downloads.filter((d) => d.job.id !== id) }));
      results.delete(id);
      keepers.delete(id);
      runNext();
      await removeNovelJob(id);
    },
    chaptersOf: async (id) => {
      const finished = results.get(id);
      if (finished) return finished;
      const download = find(id);
      return download ? chaptersSoFar(download.job.links, await keeperOf(id).load()) : [];
    },
  };
});
