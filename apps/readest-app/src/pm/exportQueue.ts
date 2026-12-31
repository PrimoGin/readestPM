import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { create } from 'zustand';
import { useLibraryStore } from '@/store/libraryStore';
import type { Book } from '@/types/book';
import type { VieneuModel } from '@/services/tts/vieneu';
import { askForBackgroundOnce as askForBackground } from '@/services/novel/backgroundPages';

// The books waiting to become MP3 files. The queue runs in Rust
// (src-tauri/src/export_queue.rs) and goes on without this page.

export interface ExportChapter {
  // Place in the whole book, from 1.
  number: number;
  title: string;
  // Chapters in a row with the same name share one file, called `fileTitle`.
  fileName: string;
  fileTitle: string | null;
  texts: string[];
}

export interface ExportJob {
  bookHash: string;
  title: string;
  author: string;
  // Under the phone's Music folder.
  folder: string;
  model: VieneuModel;
  // Without the model's prefix.
  voice: string;
  tags: boolean;
  // How fast the files are read, at the same pitch; 1 is the voice's own pace.
  speed: number;
  // The light voice with fewer steps: quicker, a little rougher.
  fast: boolean;
  // What the export screen expected it to take; null before a pace was known.
  expectedSeconds: number | null;
  chapters: ExportChapter[];
}

export interface ExportEntry {
  id: string;
  bookHash: string;
  title: string;
  folder: string;
  model: VieneuModel;
  voice: string;
  chapters: number;
  firstNumber: number;
  lastNumber: number;
  doneChapters: number;
  // 0..1 of the words, so it moves with secondsLeft.
  progress: number;
  wordsLeft: number;
  // At the pace this phone showed; null before it read long enough.
  secondsLeft: number | null;
  // Time spent reading, pauses left out: all of it once done.
  secondsSpent: number;
  expectedSeconds: number | null;
  done: boolean;
  active: boolean;
  error: string | null;
}

// In the notification, in the reader's language; see timeLeft.ts.
export interface TimeLabels {
  underMinute: string;
  minutes: string;
  hours: string;
}

interface Snapshot {
  running: boolean;
  entries: ExportEntry[];
}

interface ExportQueueState extends Snapshot {
  // Follows the queue until the returned function is called.
  watch(): () => void;
  add(job: ExportJob, cover: string | null): Promise<void>;
  remove(id: string): Promise<void>;
  start(labels: TimeLabels): Promise<void>;
  // Goes on with an export the phone closed the app under (not one the reader
  // paused); true when there was one.
  resume(labels: TimeLabels): Promise<boolean>;
  pause(): Promise<void>;
}

// The last chapter each book was exported to, for exports no longer in the
// queue. By metadata: a web novel's file changes as it grows.
const EXPORTED_KEY = 'pmExportedTo';
const loadExported = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(EXPORTED_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
};
const keyOf = ({ bookHash }: ExportEntry) =>
  useLibraryStore.getState().getBookByHash(bookHash)?.metaHash ?? bookHash;

/** The last chapter exported or waiting, 0 for none, so the next can follow. */
export const exportedTo = (book: Book, entries: ExportEntry[]): number => {
  const key = book.metaHash ?? book.hash;
  return Math.max(
    loadExported()[key] ?? 0,
    ...entries.filter((entry) => keyOf(entry) === key).map(({ lastNumber }) => lastNumber),
  );
};

export const useExportQueue = create<ExportQueueState>((set, get) => ({
  running: false,
  entries: [],
  watch: () => {
    let stopped = false;
    const unlisten = listen<Snapshot>('export-queue-changed', ({ payload }) => {
      if (!stopped) set(payload);
    });
    void invoke<Snapshot>('export_list')
      .then((now) => {
        if (!stopped) set(now);
      })
      .catch((error) => console.warn('No export queue', error));
    return () => {
      stopped = true;
      void unlisten.then((off) => off());
    };
  },
  add: async (job, cover) => set(await invoke<Snapshot>('export_add', { job, cover })),
  remove: async (id) => {
    const entry = get().entries.find((other) => other.id === id);
    set(await invoke<Snapshot>('export_remove', { id }));
    if (!entry?.done) return;
    const exported = loadExported();
    const key = keyOf(entry);
    exported[key] = Math.max(exported[key] ?? 0, entry.lastNumber);
    localStorage.setItem(EXPORTED_KEY, JSON.stringify(exported));
  },
  start: async (labels) => {
    set(await invoke<Snapshot>('export_start', { labels }));
    await askForBackground();
  },
  resume: async (labels) => {
    const now = await invoke<Snapshot | null>('export_resume', { labels });
    if (!now) return false;
    set(now);
    await askForBackground();
    return true;
  },
  pause: async () => set(await invoke<Snapshot>('export_pause')),
}));

// Words a second each voice set read on this phone.
export const loadSpeeds = async (): Promise<Partial<Record<VieneuModel, number>>> => {
  try {
    return await invoke<Partial<Record<VieneuModel, number>>>('export_speeds');
  } catch {
    return {};
  }
};
