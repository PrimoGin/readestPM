import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { create } from 'zustand';
import type { VieneuModel } from '@/services/tts/vieneu';
import { allowBackgroundWork } from '@/utils/bridge';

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
  // 0..1
  progress: number;
  done: boolean;
  active: boolean;
  error: string | null;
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
  start(): Promise<void>;
  pause(): Promise<void>;
}

const ASKED_KEY = 'pmAskedBackground';

// The phone's question is shown once; its settings can be changed any time.
const askForBackground = async () => {
  if (localStorage.getItem(ASKED_KEY)) return;
  localStorage.setItem(ASKED_KEY, '1');
  try {
    await allowBackgroundWork();
  } catch (error) {
    console.warn('Could not ask for background work', error);
  }
};

export const useExportQueue = create<ExportQueueState>((set) => ({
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
  remove: async (id) => set(await invoke<Snapshot>('export_remove', { id })),
  start: async () => {
    set(await invoke<Snapshot>('export_start'));
    await askForBackground();
  },
  pause: async () => set(await invoke<Snapshot>('export_pause')),
}));
