import { beforeEach, describe, expect, it, vi } from 'vitest';

const downloads: string[] = [];
vi.mock('@/libs/storage', () => ({
  downloadFile: vi.fn(
    async ({ url, onProgress }: { url: string; onProgress?: (p: object) => void }) => {
      downloads.push(url);
      onProgress?.({ progress: 5, total: 10, transferSpeed: 0 });
      if (url.endsWith('bad.mp3')) throw new Error('HTTP 404');
    },
  ),
}));
vi.mock('@tauri-apps/plugin-fs', () => ({ rename: vi.fn(async () => {}) }));

import {
  downloadChapters,
  loadOffline,
  offlineName,
  offlinePath,
  removeChapter,
  resetOffline,
} from '@/pm/audioOffline';
import type { AppService } from '@/types/system';

const hrefs = ['https://a/d/x/1.mp3', 'https://a/d/x/2.ogg?x=1', 'https://a/d/x/bad.mp3'];

const fakeApp = (files: string[] = []) =>
  ({
    resolveFilePath: vi.fn(async (path: string) => `/books/${path}`),
    exists: vi.fn(async () => true),
    readDirectory: vi.fn(async () => files.map((path) => ({ path, size: 1 }))),
    createDir: vi.fn(async () => {}),
    deleteFile: vi.fn(async () => {}),
  }) as unknown as AppService;

describe('offline chapters', () => {
  beforeEach(() => {
    resetOffline();
    downloads.length = 0;
  });

  it('names a chapter file by its place and extension', () => {
    expect(offlineName(0, hrefs[0]!)).toBe('1.mp3');
    expect(offlineName(1, hrefs[1]!)).toBe('2.ogg');
  });

  it('finds the finished files, not the partial ones', async () => {
    const done = await loadOffline(
      fakeApp(['h/pm-audio/2.ogg', 'h/pm-audio/1.mp3.part']),
      'h',
      hrefs,
    );
    expect([...done]).toEqual([1]);
    expect(offlinePath('h', 1)).toBe('/books/h/pm-audio/2.ogg');
    expect(offlinePath('h', 0)).toBeNull();
  });

  it('downloads chapters in turn and skips ones already there', async () => {
    const app = fakeApp(['h/pm-audio/2.ogg']);
    await loadOffline(app, 'h', hrefs);
    await downloadChapters(app, 'h', [0, 1]);
    expect(downloads).toEqual([hrefs[0]]);
    expect(offlinePath('h', 0)).toBe('/books/h/pm-audio/1.mp3');
  });

  it('reports a failed download and keeps nothing of it', async () => {
    const app = fakeApp();
    await loadOffline(app, 'h', hrefs);
    await expect(downloadChapters(app, 'h', [2])).rejects.toThrow('HTTP 404');
    expect(offlinePath('h', 2)).toBeNull();
    expect(app.deleteFile).toHaveBeenCalledWith('h/pm-audio/3.mp3.part', 'Books');
  });

  it('deletes a downloaded chapter', async () => {
    const app = fakeApp(['h/pm-audio/1.mp3']);
    await loadOffline(app, 'h', hrefs);
    await removeChapter(app, 'h', 0);
    expect(app.deleteFile).toHaveBeenCalledWith('h/pm-audio/1.mp3', 'Books');
    expect(offlinePath('h', 0)).toBeNull();
  });
});
