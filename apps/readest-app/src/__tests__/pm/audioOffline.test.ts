import { beforeEach, describe, expect, it, vi } from 'vitest';

const downloads: string[] = [];
const threading: (boolean | undefined)[] = [];
let flaky = 0;
const music: { id: number; name: string; book: string; size: number; path?: string }[] = [];
const saved: { srcPath: string; fileName: string; folder: string }[] = [];

vi.mock('@/libs/storage', () => ({
  downloadFile: vi.fn(
    async ({
      url,
      onProgress,
      singleThreaded,
    }: {
      url: string;
      onProgress?: (p: object) => void;
      singleThreaded?: boolean;
    }) => {
      downloads.push(url);
      threading.push(singleThreaded);
      onProgress?.({ progress: 5, total: 10, transferSpeed: 0 });
      if (url.endsWith('bad.mp3')) throw new Error('request failed with status code 404: ');
      if (url.endsWith('flaky.mp3') && flaky-- > 0) throw new Error('error decoding response body');
    },
  ),
}));
vi.mock('@/utils/bridge', () => ({
  saveAudioToMusic: vi.fn(
    async (request: { srcPath: string; fileName: string; folder: string }) => {
      saved.push(request);
      music.push({ id: 100 + saved.length, name: request.fileName, book: '', size: 1 });
      return { success: true };
    },
  ),
}));
const deleted: number[][] = [];
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (command: string, args: { payload: { ids?: number[] } }) => {
    if (command.endsWith('list_music_files')) return { files: music };
    if (command.endsWith('delete_music_files')) {
      deleted.push(args.payload.ids!);
      return { deleted: 1, failed: 0 };
    }
    throw new Error(command);
  }),
}));

import {
  chapterOfName,
  downloadChapters,
  loadOffline,
  offlineFolder,
  offlineName,
  offlinePath,
  removeChapter,
  resetOffline,
} from '@/pm/audioOffline';
import type { AppService } from '@/types/system';

const tracks = [
  { href: 'https://a/d/x/1.mp3', title: 'Tập 1' },
  { href: 'https://a/d/x/2.ogg?x=1' },
  { href: 'https://a/d/x/bad.mp3' },
  { href: 'https://a/d/x/flaky.mp3' },
];

const app = {
  resolveFilePath: vi.fn(async (path: string) => `/cache/${path}`),
  createDir: vi.fn(async () => {}),
  deleteFile: vi.fn(async () => {}),
} as unknown as AppService;

describe('offline chapters', () => {
  beforeEach(() => {
    resetOffline();
    downloads.length = 0;
    threading.length = 0;
    flaky = 0;
    music.length = 0;
    saved.length = 0;
    deleted.length = 0;
  });

  it('names a chapter by its number and title, and reads the number back', () => {
    expect(offlineName(0, tracks[0]!.href, 'Tập 1')).toBe('001 - Tập 1.mp3');
    expect(offlineName(1, tracks[1]!.href)).toBe('002.ogg');
    expect(offlineName(2, 'x.mp3', 'a/b: c?')).toBe('003 - a b c.mp3');
    expect(chapterOfName('012 - Tập 12 (1).mp3')).toBe(11);
    expect(chapterOfName('cover.jpg')).toBeNull();
    expect(offlineFolder('Tiên Nghịch | x.com')).toBe('readestPM/Sách nói/Tiên Nghịch x.com');
  });

  it('finds the chapters in the book’s Music folder, and where they are', async () => {
    music.push(
      { id: 7, name: '002.ogg', book: '', size: 1 },
      { id: 8, name: '001.mp3', book: 'other', size: 1 },
    );
    const done = await loadOffline('h', 'Book', tracks);
    expect([...done]).toEqual([1]);
    expect(offlinePath('h', 1)).toBe('/storage/emulated/0/Music/readestPM/Sách nói/Book/002.ogg');
    expect(offlinePath('h', 0)).toBeNull();
  });

  it('plays a chapter from the path the phone gives, as on iOS', async () => {
    music.push({
      id: 9,
      name: '001.mp3',
      book: '',
      size: 1,
      path: '/Documents/Sách nói/Book/001.mp3',
    });
    await loadOffline('h', 'Book', tracks);
    expect(offlinePath('h', 0)).toBe('/Documents/Sách nói/Book/001.mp3');
  });

  it('downloads chapters in turn into Music, skipping ones already there', async () => {
    music.push({ id: 7, name: '002.ogg', book: '', size: 1 });
    await loadOffline('h', 'Book', tracks);
    await downloadChapters(app, 'h', [0, 1]);
    expect(downloads).toEqual([tracks[0]!.href]);
    expect(saved).toEqual([
      {
        srcPath: '/cache/pm-audio/h-1.part',
        fileName: '001 - Tập 1.mp3',
        folder: 'readestPM/Sách nói/Book',
      },
    ]);
    expect(offlinePath('h', 0)).toBe(
      '/storage/emulated/0/Music/readestPM/Sách nói/Book/001 - Tập 1.mp3',
    );
    expect(app.deleteFile).toHaveBeenCalledWith('pm-audio/h-1.part', 'Cache');
  });

  it('reports a failed download and keeps nothing of it', async () => {
    await loadOffline('h', 'Book', tracks);
    await expect(downloadChapters(app, 'h', [2])).rejects.toThrow('status code 404');
    // A file that isn't there is not asked for again.
    expect(downloads).toEqual([tracks[2]!.href]);
    expect(saved).toEqual([]);
    expect(offlinePath('h', 2)).toBeNull();
  });

  it('fetches a chapter in one stream, and again when the connection drops', async () => {
    vi.useFakeTimers();
    try {
      flaky = 2;
      await loadOffline('h', 'Book', tracks);
      const done = downloadChapters(app, 'h', [3]);
      await vi.runAllTimersAsync();
      await done;
      expect(downloads).toEqual([tracks[3]!.href, tracks[3]!.href, tracks[3]!.href]);
      // archive.org drops some of eight 1 MB range requests at once: one stream.
      expect(threading).toEqual([true, true, true]);
      expect(offlinePath('h', 3)).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('deletes a downloaded chapter from Music', async () => {
    music.push({ id: 9, name: '001 - Tập 1.mp3', book: '', size: 1 });
    await loadOffline('h', 'Book', tracks);
    await removeChapter('h', 0);
    expect(deleted).toEqual([[9]]);
    expect(offlinePath('h', 0)).toBeNull();
  });
});
